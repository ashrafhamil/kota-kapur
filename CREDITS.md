# Credits

Kota Kapur is built on [Bay City](https://github.com/varunkar2003/bay-city) by varunkar2003 (MIT, see [LICENSE](LICENSE)): engine, driving, police, characters' animation code, trees and street furniture. The Ipoh map, buildings, shops, everyday cars (own generator, tools/blender/cars.py), story and text were made for this project.

Map data: © OpenStreetMap contributors, Open Database Licence (ODbL). https://www.openstreetmap.org/copyright

Shop names, people and events are invented.

The code is under the MIT licence. The downloaded assets below keep their own licences:

- People and their animations: Microsoft Rocketbox Avatar Library, Copyright (c) Microsoft Corporation, MIT licence (same terms as [LICENSE](LICENSE)). Bodies, heads and faces recombined, skin, eyes and clothes recoloured, flags and badges removed, songkok, sarong and samping added; built by `tools/people-read.mjs`, `tools/people.mjs` and `tools/people-moves.mjs`. https://github.com/microsoft/Microsoft-Rocketbox
- Surface textures, sky and some props: Poly Haven, CC0. https://polyhaven.com
- Clouds and road grain, repacked by `tools/ground.mjs`: Poly Haven, CC0. https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky, https://polyhaven.com/a/farm_field_puresky, https://polyhaven.com/a/asphalt_pit_lane
- Leaf sheets for the trees and hedges: ambientCG, CC0: LeafSet014, LeafSet022, LeafSet023, LeafSet024, Foliage001. https://ambientcg.com/view?id=LeafSet014 (same address with each name)
- More plants and rock: Poly Haven, CC0: jacaranda_tree, fern_02, weed_plant_02, calathea_orbifolia_01 (leaf textures only), jolcham_oak_bark_01, marble_cliff_01, marble_cliff_03, trashbag, plastic_monobloc_chair_01. https://polyhaven.com/a/jacaranda_tree (same address with each name)
- Building surfaces in `fac_diff.webp` and `fac_nor.webp` (repacked by `tools/facade/sheet.mjs`): Poly Haven, CC0. [painted_plaster_wall](https://polyhaven.com/a/painted_plaster_wall), [worn_mossy_plasterwall](https://polyhaven.com/a/worn_mossy_plasterwall), [roof_09](https://polyhaven.com/a/roof_09), [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02), [corrugated_iron_02](https://polyhaven.com/a/corrugated_iron_02), [rusty_corrugated_iron](https://polyhaven.com/a/rusty_corrugated_iron), [painted_metal_shutter](https://polyhaven.com/a/painted_metal_shutter), [wood_peeling_paint_weathered](https://polyhaven.com/a/wood_peeling_paint_weathered), [plaster_grey_04](https://polyhaven.com/a/plaster_grey_04), [long_white_tiles](https://polyhaven.com/a/long_white_tiles). Shutters, vents, grilles, floor tiles, garlands and signs were drawn for this project; the shop interiors were modelled and rendered in Blender for it.
- "Car Concept": (c) 2024 Darmstadt Graphics Group GmbH, model and textures by Eric Chadwick, CC BY 4.0. https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept (resized and simplified)
- Hypercar and off-road cars: drcollect/collect-cars on GitHub, CC BY 4.0 (resized and simplified)
- Engine loops: "Racing Car Engine Sound Loops", OpenGameArt, CC0. https://opengameart.org/content/racing-car-engine-sound-loops
- Gunshots: Vincent Sevedge, (c) 2009. https://opengameart.org/content/gunshot-sounds (the page says CC0, the licence file in the download says CC BY 3.0, https://creativecommons.org/licenses/by/3.0/; trimmed)
- Helicopter: OpenGameArt, CC0. https://opengameart.org/content/helicopter-sfx
- Street sound: "Sunday in the city street noise1", Wikimedia Commons, public domain (shortened)

All models and the textures in `public/assets/tex` were repacked by `tools/compress.mjs` (models without loss, textures from JPG or PNG to WebP).

CC BY 4.0: https://creativecommons.org/licenses/by/4.0/

Picture code: the upscaler follows the formulas of AMD FidelityFX Super Resolution 1 (Copyright (c) 2021 Advanced Micro Devices, Inc., MIT), the film curve follows AgX by Troy Sobotka in the fit by Benjamin Wrensch (MIT).

Libraries: three.js (MIT), Rapier (Apache 2.0), Vite (MIT).
