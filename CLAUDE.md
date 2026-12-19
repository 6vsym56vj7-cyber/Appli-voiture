# Notes pour Claude (sessions autonomes)

L'utilisateur écrit en français : répondre et écrire l'interface en français.

## Architecture
- `troncon/` : app principale, publiée comme artifact claude.ai. Slug `0c030c44-7f93-4f14-b2d7-dbd67637535c` (publish_files avec index.html, app.js, map.json, tools/*). JS sans framework, carte en canvas, Path2D par classe de route.
  - db de l'artifact : `efforts/{uid}` = `{best:{"segId|cat":{t,at,ts,n,last}}, veh}` ; `social/{uid}` = `{add,ign,likes,kudos}` ; `routes/{uid}` = `{list:[…]}`.
  - Vues (hash) : carte, parcours, classements, fil, amis, profil.
  - Dans claude.ai la géolocalisation est bloquée : c'est pour ça que `docs/` existe.
- `docs/` : PWA Tronçon GPS, servie par GitHub Pages (main, /docs) sur https://6vsym56vj7-cyber.github.io/Appli-voiture/ ; tout push sur main la met à jour. (index.html, gps.js, sw.js, manifest, icons, map.json). Départ et arrivée par franchissement de lignes (portes de ±25 m perpendiculaires au tronçon), arrivée validée si ≥85 % des points de passage ont été vus. Historique en localStorage (`tg.hist`), records `tg.best.<id>|<cat>`. Export GPX importable dans Tronçon. `?demo` simule une course.
- `tools/` : ov.py (téléchargement Overture, release 2026-12-16.0, S3 anonyme us-west-2) et build.py (écrit map.json).

## map.json
`{nodes,w,h,o:[LON0,LAT0,KX,KY],roads:[[cls,coords,lim,ow,a,b]],water,green,tron:[{id,n,k,m,tl,t8,lim,lims,p}]}`. x = (lon−LON0)·KX, y = (LAT0−lat)·KY, en mètres. cls 0 voie rapide … 6 service ; ow 0 double sens, 1 sens direct, −1 sens inverse, 9 interdit aux voitures.

## Décisions de l'utilisateur (ne pas revenir dessus)
- **Pas de temps minimum légal** : tout temps > 0 est accepté. Le temps aux limitations n'est affiché qu'en référence.
- Ville : La Rochelle. Style épuré, coloré, inspiré de Strava. Couleur de marque #2a4bff.
- Couleurs des catégories : citadine #ff5a4f, berline #2e6bff, suv #00a88a, sportive #e8175d, électrique #0aa5e0, moto #ff8a00, utilitaire #7a4dff, poids lourd #d99a00.

## Git
Pousser directement sur `main` (pas de pull request), sauf demande contraire.
