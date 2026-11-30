
#!/usr/bin/env python3

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys

from pathlib import Path, PurePosixPath
from typing import Any


ROOT_DIR = Path(__file__).resolve().parents[1]

MEDIA_DIR = ROOT_DIR / "media"
VIDEOS_DIR = MEDIA_DIR / "videos"
OUTPUT_DIR = MEDIA_DIR / "hls-vod"
CATALOGUE_FILE = MEDIA_DIR / "catalog.json"

CONTAINER_OUTPUT_DIR = "/media/hls-vod"

# Paramètres de segmentation VOD.
SEGMENT_DURATION = 4
VIDEO_FPS = 30
GOP_SIZE = SEGMENT_DURATION * VIDEO_FPS


def load_catalogue() -> dict[str, Any]:
    if not CATALOGUE_FILE.is_file():
        raise FileNotFoundError(
            f"Catalogue introuvable : {CATALOGUE_FILE}"
        )

    with CATALOGUE_FILE.open("r", encoding="utf-8") as file:
        catalogue = json.load(file)

    if not isinstance(catalogue, dict):
        raise ValueError("Le catalogue doit être un objet JSON.")

    if not isinstance(catalogue.get("items"), list):
        raise ValueError("Le catalogue ne contient pas de liste items.")

    if not isinstance(catalogue.get("protocols"), dict):
        raise ValueError("La configuration protocols est invalide.")

    return catalogue


def validate_media_id(media_id: str) -> None:
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", media_id):
        raise ValueError(f"Identifiant média invalide : {media_id}")


def resolve_video_source(item: dict[str, Any]) -> tuple[Path, str]:
    media_id = item.get("id")

    if not isinstance(media_id, str):
        raise ValueError("Identifiant média absent ou invalide.")

    validate_media_id(media_id)

    paths = item.get("paths")

    if not isinstance(paths, dict):
        raise ValueError(f"Chemins absents pour {media_id}.")

    http_path = paths.get("http")

    if not isinstance(http_path, str):
        raise ValueError(f"Chemin HTTP absent pour {media_id}.")

    relative_path = PurePosixPath(http_path.lstrip("/"))

    if (
        len(relative_path.parts) != 2
        or relative_path.parts[0] != "videos"
        or relative_path.parts[1] in ("", ".", "..")
    ):
        raise ValueError(
            f"Chemin vidéo non autorisé pour {media_id}: {http_path}"
        )

    filename = relative_path.parts[1]

    source = (VIDEOS_DIR / filename).resolve()
    videos_root = VIDEOS_DIR.resolve()

    if not source.is_relative_to(videos_root):
        raise ValueError("Le fichier source sort du dossier vidéos.")

    if not source.is_file():
        raise FileNotFoundError(
            f"Fichier vidéo introuvable : {source}"
        )

    container_source = f"/media/videos/{filename}"

    return source, container_source


def update_catalogue(
    catalogue: dict[str, Any],
    item: dict[str, Any],
) -> None:
    protocols = catalogue["protocols"]
    http_config = protocols.get("http", {})

    http_port = http_config.get("port", 8080)
    http_scheme = http_config.get("scheme", "http")

    protocols["hls_vod"] = {
        "scheme": http_scheme,
        "port": http_port,
    }

    media_id = item["id"]

    item.setdefault("paths", {})["hls_vod"] = (
        f"/hls-vod/{media_id}/index.m3u8"
    )

    temporary_file = CATALOGUE_FILE.with_suffix(".json.tmp")

    with temporary_file.open("w", encoding="utf-8") as file:
        json.dump(
            catalogue,
            file,
            indent=2,
            ensure_ascii=False,
        )
        file.write("\n")

    os.replace(temporary_file, CATALOGUE_FILE)


def replace_output_directory(
    temporary_dir: Path,
    output_dir: Path,
    media_id: str,
) -> None:
    backup_dir = OUTPUT_DIR / f".{media_id}.backup-{os.getpid()}"

    if backup_dir.exists():
        shutil.rmtree(backup_dir)

    if output_dir.exists():
        output_dir.rename(backup_dir)

    try:
        temporary_dir.rename(output_dir)
    except OSError:
        if backup_dir.exists():
            backup_dir.rename(output_dir)
        raise

    if backup_dir.exists():
        shutil.rmtree(backup_dir)


def generate_hls_vod(
    item: dict[str, Any],
    catalogue: dict[str, Any],
) -> None:
    media_id = item["id"]

    source, container_source = resolve_video_source(item)

    temporary_name = f".{media_id}.tmp-{os.getpid()}"

    temporary_dir = OUTPUT_DIR / temporary_name
    output_dir = OUTPUT_DIR / media_id

    if temporary_dir.exists():
        shutil.rmtree(temporary_dir)

    temporary_dir.mkdir(parents=True, exist_ok=True)

    container_temp_dir = f"{CONTAINER_OUTPUT_DIR}/{temporary_name}"

    playlist_output = f"{container_temp_dir}/index.m3u8"

    segment_output = (
        f"{container_temp_dir}/segment_%05d.ts"
    )

    command = [
        "docker",
        "compose",
        "exec",
        "-T",
        "mediamtx",
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "warning",
        "-y",
        "-i",
        container_source,

        # Sélection des pistes.
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",

        # Encodage vidéo compatible.
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "22",
        "-profile:v",
        "main",
        "-pix_fmt",
        "yuv420p",
        "-flags",
        "+cgop",

        # Images clés régulières.
        "-g",
        str(GOP_SIZE),
        "-keyint_min",
        str(GOP_SIZE),
        "-sc_threshold",
        "0",
        "-force_key_frames",
        f"expr:gte(t,n_forced*{SEGMENT_DURATION})",

        # Audio AAC-LC.
        "-c:a",
        "aac",
        "-profile:a",
        "aac_low",
        "-b:a",
        "128k",
        "-ar",
        "48000",
        "-ac",
        "2",

        # Génération HLS VOD.
        "-f",
        "hls",
        "-hls_time",
        str(SEGMENT_DURATION),
        "-hls_playlist_type",
        "vod",
        "-hls_list_size",
        "0",
        "-hls_segment_type",
        "mpegts",
        "-hls_flags",
        "independent_segments+temp_file",
        "-hls_segment_filename",
        segment_output,
        playlist_output,
    ]

    print(f"\nGénération HLS VOD : {media_id}")
    print(f"Source : {source}")

    try:
        subprocess.run(
            command,
            cwd=ROOT_DIR,
            check=True,
        )

        playlist_file = temporary_dir / "index.m3u8"

        if not playlist_file.is_file():
            raise RuntimeError(
                f"Playlist non générée pour {media_id}."
            )

        playlist_content = playlist_file.read_text(
            encoding="utf-8"
        )

        if "#EXT-X-PLAYLIST-TYPE:VOD" not in playlist_content:
            raise RuntimeError(
                f"La playlist {media_id} n'est pas identifiée VOD."
            )

        if "#EXT-X-ENDLIST" not in playlist_content:
            raise RuntimeError(
                f"La playlist {media_id} n'est pas terminée."
            )

        segments = list(temporary_dir.glob("*.ts"))

        if not segments:
            raise RuntimeError(
                f"Aucun segment généré pour {media_id}."
            )

        # Publication atomique du nouveau dossier.
        replace_output_directory(
            temporary_dir,
            output_dir,
            media_id,
        )

        # Mise à jour du chemin dans le catalogue.
        update_catalogue(catalogue, item)

        print(f"Terminé : {media_id}")
        print(f"Segments générés : {len(segments)}")
        print(f"Playlist : {output_dir / 'index.m3u8'}")

    except (subprocess.CalledProcessError, OSError, RuntimeError):
        if temporary_dir.exists():
            shutil.rmtree(temporary_dir)

        raise


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Génère les playlists HLS VOD de SpotyTube."
    )

    parser.add_argument(
        "--id",
        dest="media_id",
        help="Génère uniquement le média portant cet identifiant.",
    )

    args = parser.parse_args()

    try:
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

        catalogue = load_catalogue()

        videos = [
            item
            for item in catalogue["items"]
            if item.get("type") == "video"
        ]

        if args.media_id:
            videos = [
                item
                for item in videos
                if item.get("id") == args.media_id
            ]

            if not videos:
                raise ValueError(
                    f"Aucune vidéo trouvée avec l'identifiant "
                    f"{args.media_id}."
                )

        print(f"Nombre de vidéos à traiter : {len(videos)}")

        for item in videos:
            generate_hls_vod(item, catalogue)

        print("\nGénération HLS VOD terminée.")

        return 0

    except Exception as error:
        print(
            f"\nERREUR : {error}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
