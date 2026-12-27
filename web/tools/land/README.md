# land

Ground of `/farm` and `/pinetum`, from open surveys (LINZ, CC BY 4.0). Python: rasterio, numpy, scipy, scikit-image, numba, pyproj, pillow.

| step | makes |
| --- | --- |
| `node check.mjs` | newer surveys over the farm; exit 3 when there are |
| `surveys.json` | which surveys are used, farm and wide frames (NZTM) |
| `python src.py` | `dem dsm p26_5 w2 w2s w2p` `.npy` in the working folder |
| `python creeks.py` | `stream` in `farm-map.json` |
| `python trees.py` | `farm-trees.bin` |
| `python ground.py wide`, `python ground.py all` | drawing, 128 m squares in `tmp/` |
| `python tiles.py --put` | `farm-t/`; `tiles`, `has`, `tv` in `farm-map.json` |
| `python plate.py` | `pinetum-art.webp` |

- One square again: delete its `tmp/bX_Y.npy`, run `ground.py all`, then `tiles.py --put`.
- `farm-t/3-9-0.webp` was missing (one blurred square). It is made from `2-4-0.webp`, doubled and eased to its neighbours; after `tiles.py --put`, see that it is still there and counted in `has`.
- `masks.npz`: river bed, running water, farm, roofs, river line; 1 m grid of the farm frame.
- Paddocks, fences, gates, troughs, ponds, buildings: `farm-map.json`, drawn by eye from the photographs.
