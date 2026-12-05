# SpotyTube — starter kit de marque et design system

## Assets à extraire dans `mobile/`
Les chemins de ce pack sont déjà alignés avec la structure Expo :
- `assets/images/icon.png` — icône principale carrée sur fond noir.
- `assets/images/android-icon-foreground.png` — premier plan transparent pour Adaptive Icon.
- `assets/images/android-icon-background.png` — fond Adaptive Icon OLED noir.
- `assets/images/android-icon-monochrome.png` — calque monochrome Android.
- `assets/images/splash-icon.png` — lockup pour le splash Expo.
- `assets/branding/spotytube-logo-lockup.png` — logo vertical complet.
- `assets/branding/spotytube-wordmark.png` — wordmark horizontal et signature.
- `assets/branding/spotytube-symbol.png` — symbole seul sur fond transparent.
- `assets/branding/spotytube-splash-preview.png` — aperçu de composition portrait.
- `design-system/design-tokens.json` — premières variables de design system.

## Configuration Expo à ajuster ensuite
Dans `app.json`, conserver les chemins existants. Pour `expo-splash-screen`, augmenter `imageWidth` de 76 à environ 240–260 dp après vérification visuelle sur appareil. Le fond reste `#000000`.

## Direction artistique approuvée
- Canvas OLED : `#000000`.
- Surfaces : `#0E0E0E`, `#131313`, `#1C1B1B`.
- Bordures : `#2A2A2A`.
- Rouge de marque : `#E10600`; accent lumineux : `#FF2A1A`.
- Utiliser `#E10600` pour les CTA rouges avec texte blanc (contraste mesuré ≈ 4.97:1). Réserver `#FF2A1A` aux accents lumineux/décoratifs ou l’associer à un texte sombre : le blanc sur ce rouge vif n’atteint pas 4.5:1 pour du texte courant.
- Texte : `#FFFFFF`, `#C0C0C0`, `#8A8A8A`.
- Typographie : Geist.

## Exigences UX de base
- Cibles tactiles : 44 dp minimum, 48 dp recommandés.
- Contraste : viser au moins 4.5:1 pour le texte courant et 3:1 pour le grand texte.
- Ne jamais communiquer un état uniquement par la couleur : ajouter libellé et/ou icône.
- Définir les états loading, empty, error, success, disabled et focus pour chaque composant concerné.
- Respecter les safe areas, l'agrandissement du texte et la réduction des animations.
- Préférer des libellés explicites, des zones tactiles généreuses et une navigation cohérente.
- Réserver le rouge aux actions principales, états actifs et accents significatifs.
- Maintenir une hiérarchie typographique et des espacements cohérents sur tous les écrans.

Ce kit constitue une première base visuelle. Les tokens devront être affinés pendant l'audit de tous les écrans et validés sur plusieurs tailles d'appareil.
