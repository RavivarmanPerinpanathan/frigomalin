# Référence concise — Open Food Facts

## Documentation officielle

- [Documentation générale de l’API](https://openfoodfacts.github.io/openfoodfacts-server/api/)
- [Cheat sheet officielle](https://openfoodfacts.github.io/openfoodfacts-server/api/ref-cheatsheet/)
- [Conditions d’utilisation et de réutilisation](https://world.openfoodfacts.org/terms-of-use)

L’API v2 est dépréciée mais maintenue pour compatibilité ; la documentation recommande v3 pour les nouvelles intégrations. Le lab demande explicitement v2 : vérifier la référence officielle et prévoir une migration avant une intégration durable. Les données sont collaboratives et leur exactitude, complétude ou disponibilité n’est pas garantie.

## Recherche d’un produit

```text
GET https://world.openfoodfacts.org/api/v2/product/{code}.json?fields=code,status,status_verbose,product_name,product_name_fr,brands,categories,quantity
```

Le paramètre `fields` limite les données retournées. Conserver `{code}` comme chaîne afin de ne pas perdre de zéros initiaux. Pour les requêtes de lecture, l’API ne requiert pas d’authentification ; utiliser un User-Agent personnalisé au format recommandé `AppName/Version (ContactEmail)`. Éviter les appels répétés : la limite publiée est de 15 requêtes de lecture de produit par minute et par adresse IP. La documentation conseille l’environnement staging pour les essais manuels ; les tests automatisés du projet doivent simuler les réponses et ne contacter aucun environnement.

Dans une application web statique, le navigateur contrôle le User-Agent et peut refuser ou retirer une tentative de remplacement depuis `fetch`. FrigoMalin n’ayant pas de backend, la recherche côté navigateur utilise le User-Agent du navigateur ; ne pas prétendre qu’un User-Agent applicatif est envoyé. Si Open Food Facts exige un identifiant applicatif personnalisé pour ce cas d’usage, réévaluer cette contrainte d’architecture avant tout relais serveur.

## Réponse et validation

Les réponses v2 usuelles indiquent `status` (`1` trouvé, `0` non trouvé), `status_verbose`, `code` et, si trouvé, `product`. La forme doit être validée à l’exécution : JSON décodé en `unknown`, objet non nul, `status` numérique reconnu, `product` objet pour le statut trouvé, et code identique au code demandé. Les propriétés utilisées doivent elles-mêmes être des chaînes (ou, pour les tableaux employés, des tableaux de chaînes). Aucune assertion de type non vérifiée ni `any`.

| Champ API | Usage indicatif dans le formulaire | Facultatif |
|---|---|---|
| `product_name_fr`, puis `product_name` | Nom suggéré, avec repli sur le nom non localisé | Oui |
| `brands` | Marque, si le modèle du formulaire la prévoit | Oui |
| `quantity` | Texte de quantité/format à vérifier | Oui |
| `categories` | Suggestion de catégorie à confirmer et mapper vers les catégories FrigoMalin | Oui |

Les propriétés absentes ou vides restent non renseignées. Ne pas copier une catégorie Open Food Facts directement dans une union métier sans mapping explicite. Une date de péremption n’est pas fournie par le code-barres : elle est toujours saisie par l’utilisateur.

## Délais, annulation et cache

Fixer un délai maximal applicatif de **5 secondes** (choix de conception FrigoMalin, non exigence Open Food Facts). Un `AbortController` permet d’annuler par délai ou action utilisateur. Couvrir l’obtention de la réponse et la lecture du JSON, différencier timeout, annulation volontaire, erreur HTTP/réseau, réponse invalide et produit inconnu ; nettoyer minuteur et écouteurs dans tous les cas.

Mettre en cache localement uniquement une réponse validée, indexée par code-barres, avec source et date de récupération. FrigoMalin considère une entrée de plus de 30 jours comme ancienne : l’afficher avec sa date de récupération et offrir une actualisation explicite. Réutiliser une donnée récente pour éviter une requête superflue. En cas de cache absent ou d’échec réseau, laisser l’utilisateur remplir le formulaire sans réseau. Si le cache est persistant, suivre le schéma/migrations IndexedDB du projet ; ne pas faire de repli silencieux vers un stockage concurrent.

## Scan et caméra

Détecter `BarcodeDetector` à l’exécution et ne pas supposer sa disponibilité ou la prise en charge du format demandé. Sans prise en charge, laisser saisir le code manuellement. La caméra ne démarre qu’après action explicite et autorisation. Arrêter toutes les pistes de `MediaStream` dès qu’un code est lu, à l’annulation, à la fermeture ou en cas d’erreur/démontage ; ne conserver aucune image.

## Attribution et conditions

Attribuer Open Food Facts avec un lien vers [openfoodfacts.org](https://openfoodfacts.org) et, pour une donnée relative à un produit précis, vers sa [fiche produit](https://world.openfoodfacts.org/product/3017620422003). La base est sous [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1.0/) ; les contenus individuels sous [Database Contents License 1.0](https://opendatacommons.org/licenses/dbcl/1.0/) ; les images sous [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/deed.en). Les réutilisations et œuvres dérivées sont soumises aux obligations d’attribution et de partage à l’identique applicables ; vérifier les licences selon le contenu et l’usage. Ce skill ne réutilise aucune image. Les conditions officielles peuvent évoluer et leur version française prévaut en cas de divergence.

## Échantillons

- [`product-found.json`](./product-found.json) : réponse réellement récupérée, réduite et accompagnée de ses métadonnées de source.
- [`product-not-found.json`](./product-not-found.json) : fixture illustrative synthétique, expressément non issue d’une récupération réelle.
