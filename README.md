# Appli-voiture — Tronçon

Une appli dans l'esprit de Strava, mais pour la route, à La Rochelle : tronçons chronométrés, classements par catégorie de véhicule, parcours créés par les utilisateurs, amis et fil d'activité.

## Ce que contient le dépôt

| Dossier | Rôle |
|---|---|
| `troncon/` | L'application principale (carte, tronçons, parcours, classements, fil, amis, profil). Publiée comme artifact claude.ai. |
| `docs/` | **Tronçon GPS**, l'app mobile (PWA) qui chronomètre avec le vrai GPS du téléphone. |
| `tools/` | Les scripts qui génèrent `map.json` à partir des données Overture Maps (OpenStreetMap). |

## Tronçon GPS (`docs/`)

En ligne : **https://6vsym56vj7-cyber.github.io/Appli-voiture/**

1. Choisissez un tronçon puis appuyez sur **START**.
2. Rendez-vous à la ligne de départ **A**. Le chrono démarre tout seul quand vous la franchissez.
3. Le chrono s'arrête tout seul quand vous franchissez la ligne d'arrivée **B**, après avoir suivi au moins 85 % du tronçon.
4. **Exporter GPX**, puis importez le fichier dans Tronçon (bouton GPS de la carte) pour publier le temps.

L'onglet **Trajet libre** enregistre tout un trajet (distance, moyenne, vitesse max) et détecte les tronçons traversés. L'écran reste allumé pendant la course, et l'app marche hors ligne une fois installée (« Ajouter à l'écran d'accueil »).

Pour l'essayer sans voiture, ajoutez `?demo` à l'adresse (ou `?demo=fast`) : la position est simulée le long du tronçon.

### L'héberger

Le GPS d'un navigateur ne fonctionne qu'en HTTPS. Le plus simple est GitHub Pages : Settings → Pages → Branch `main`, dossier `/docs`. Pages sur un dépôt **privé** demande un compte GitHub payant ; sinon, rendez le dépôt public ou déposez `docs/` sur Netlify ou Cloudflare Pages (gratuit).

En local : `cd docs && python3 -m http.server` puis http://localhost:8000 (le GPS fonctionne sur `localhost`).

## Données de la carte

`tools/ov.py` télécharge les routes, l'eau et les espaces verts depuis Overture Maps (S3 public), et `tools/build.py` produit `map.json` (graphe routier, sens uniques, limitations, 13 tronçons). Après une régénération, copiez `map.json` dans `troncon/` et `docs/`.

Données cartographiques © contributeurs OpenStreetMap, via Overture Maps Foundation.
