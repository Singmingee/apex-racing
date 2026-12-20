# APEX RACING · 3D Vehicle Model Credits

All real `.glb` vehicle models used in APEX RACING are credited to their original authors under the license listed below.
Models were texture-optimised (≤512px) and normalised for in-game use; original licenses are preserved.

| Model file | Size | Car in game | Class | Original title | Author | Source | License |
|---|---|---|---|---|---|---|---|
| `assets/models/cc_endurance.glb` | 0.39 MB | CONCEPT ENDURANCE | CLASS S | Concept Endurance Prototype | drcollect | github.com/drcollect/collect-cars | CC BY 4.0 |
| `assets/models/cc_hypercar.glb` | 0.32 MB | CONCEPT HYPERCAR | CLASS S | Concept Hypercar | drcollect | github.com/drcollect/collect-cars | CC BY 4.0 |
| `assets/models/cc_rally.glb` | 0.73 MB | CONCEPT RALLY-RAID | CLASS B | Concept Rally-Raid | drcollect | github.com/drcollect/collect-cars | CC BY 4.0 |
| `assets/models/cc_wedge.glb` | 0.19 MB | CONCEPT WEDGE '80s | CLASS A | Concept 80s Wedge | drcollect | github.com/drcollect/collect-cars | CC BY 4.0 |
| `assets/models/dg_gt43.glb` | 1.70 MB | MERCEDES-AMG GT 43 4-DOOR | CLASS B | AMG GT 4-Door Coupe (X290) | ZapupaNekra | sketchfab.com | CC BY 4.0 |
| `assets/models/fr_458.glb` | 1.60 MB | FERRARI 458 ITALIA | CLASS A | Ferrari 458 Italia | three.js examples contributors | github.com/mrdoob/three.js | MIT |
| `assets/models/rh_boxer.glb` | 0.22 MB | SUBARU IMPREZA WRX STI | CLASS D | 2006 Impreza WRX STI (low-poly) | iammoney45 (via game-rhyflitzer) | sketchfab.com/iammoney45 | CC BY 4.0 |
| `assets/models/rh_bulldog.glb` | 0.44 MB | APEX CLASSIC V8 SEDAN | CLASS C | Classic Sedan (low-poly) | popit228fm (via game-rhyflitzer) | sketchfab.com/popit228fm | CC BY 4.0 |
| `assets/models/rh_chiron.glb` | 0.82 MB | BUGATTI CHIRON | CLASS A | Bugatti Chiron (low-poly) | ALIEEEN (via game-rhyflitzer) | sketchfab.com/ALIEEEN | CC BY 4.0 |
| `assets/models/rh_dmc.glb` | 0.18 MB | DELOREAN DMC-12 | CLASS D | DeLorean DMC-12 (low-poly) | JEX-D (via game-rhyflitzer) | sketchfab.com/JEX-D | CC BY 4.0 |
| `assets/models/rh_p1.glb` | 0.89 MB | MCLAREN P1 | CLASS A | McLaren P1 (low-poly) | hartwelkisaka (via game-rhyflitzer) | sketchfab.com/hartwelkisaka | CC BY 4.0 |
| `assets/models/rh_xke.glb` | 0.58 MB | JAGUAR XKE 1962 | CLASS D | 1962 Jaguar XKE Coupe (low-poly) | tonielpro520 (via game-rhyflitzer) | sketchfab.com/tonielpro520 | CC BY 4.0 |
| `assets/models/rm_f1.glb` | 2.82 MB | APEX F1 2022 | CLASS D | F1 2022 car | Blender458 | sketchfab.com/Blender458 | CC BY 4.0 |
| `assets/models/tr_296gt3.glb` | 2.42 MB | FERRARI 296 GT3 | CLASS A | Ferrari 296 GT3 | WillItBlender | willitblender.dev | CC0 1.0 |
| `assets/models/tr_911gt3.glb` | 5.00 MB | PORSCHE 911 GT3 RS | CLASS A | Porsche 911 GT3 RS (992) | WillItBlender | willitblender.dev | CC0 1.0 |
| `assets/models/tr_egt.glb` | 2.17 MB | APEX E-GT ELECTRIC | CLASS C | E-GT Electric Grand Tourer | tevy.dev | tevy.dev/models/electric-gt | CC0 1.0 |
| `assets/models/tr_f1_2026.glb` | 1.83 MB | APEX F1 2026 CONCEPT | CLASS S | LC26 Prototype (F1 2026 concept) | Qvist Designs · steering wheel DeX | qvistdesigns.framer.website | CC BY 4.0 |
| `assets/models/tr_gt.glb` | 0.91 MB | APEX SPORT COUPE | CLASS D | Sports Coupe (red) | WillItBlender | willitblender.dev | CC0 1.0 |
| `assets/models/tr_lmdh.glb` | 1.89 MB | APEX LMDH ENDURANCE | CLASS B | LC-LMDH Endurance Prototype | kilianhoffmann13 | sketchfab.com | CC BY 4.0 |
| `assets/models/tr_v8_69.glb` | 1.58 MB | APEX V8 '69 MUSCLE | CLASS C | V8 '69 Muscle Car | tevy.dev | tevy.dev/models/muscle-car | CC0 1.0 |
| `assets/models/tr_vxr12.glb` | 6.62 MB | APEX VXR-12 SUPERCAR | CLASS S | VXR-12 Mid-Engine Supercar | tevy.dev | tevy.dev/models/supercar | CC0 1.0 |

- Total shipped models: 21 files · lazy-loaded on demand — only the selected / racing cars are fetched (LRU cache keeps at most 2 source GLBs in RAM).
- v10.1 quality audit cut 11 files that were broken, overweight, or visibly toy-like: `dg_q50`, `tr_f1_2025`, `cc_streamliner`, `rh_beetle`, `rh_knight`, `zj_bluehour`, `zj_broadside`, `zj_longnote`, `zj_quickstep`, `zj_skipjack`, `zj_windshift`.
- Procedural cars, tracks, textures, audio and UI are original © APEX RACING.
- Third-party runtime libraries: three.js (MIT), GLTFLoader / DRACOLoader / KTX2Loader / BufferGeometryUtils (three.js MIT), meshoptimizer decoder (MIT), Basis Universal transcoder (Apache-2.0), Zstandard decoder (MIT).
