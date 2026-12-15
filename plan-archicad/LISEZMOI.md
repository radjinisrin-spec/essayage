# Maison RDC – fichiers pour ArchiCAD

| Fichier | Contenu |
|---|---|
| `maison_RDC.ifc` | **Maquette 3D complète** : murs 20 cm (h. 3,00), dalle toiture + acrotère (h. 3,60), dallage, portes, fenêtres, oculus, bloc pierre, cadre aile gauche, auvent d'entrée, lames verticales, terrasse bois, zones (pièces) |
| `plan_RDC.dxf` | Plan 2D (calques MURS, PORTES, FENETRES, TEXTES, TERRASSES, COTES) |
| `facade_avant.png`, `vue_3D.png`, `plan_RDC.png/.pdf` | Aperçus |
| `sources/` | Scripts Python qui génèrent tout (modifier `donnees.py` puis relancer) |

## Import dans ArchiCAD (projet ouvert)
1. **Fichier › Interopérabilité › Fusionner…** (ou *Fichier › Ouvrir* pour un projet séparé), choisir `maison_RDC.ifc`.
2. Traducteur : « Traducteur général IFC » ; type d'import : éléments ArchiCAD.
3. Les éléments arrivent sur l'étage RDC (niveau 0,00), à l'origine du projet : murs → Murs, dalles → Dalles, portes/fenêtres → objets Porte/Fenêtre, pièces → Zones.
4. Appliquer ensuite vos matériaux (enduit blanc, parement pierre ardoise sur le bloc, bois sur la terrasse) et remplacer si besoin les portes/fenêtres par vos objets de bibliothèque.

## Régénérer
```
pip install ifcopenshell ezdxf shapely matplotlib
cd sources && python3 maison_ifc.py ../maison_RDC.ifc && python3 plan.py .. && python3 rendu.py ../maison_RDC.ifc ..
```
