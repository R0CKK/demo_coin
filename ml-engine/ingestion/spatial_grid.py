from shapely.geometry import Polygon, box, mapping, shape


def build_parcel_preview_cells(geojson_polygon: dict, grid_n: int = 6) -> list[dict]:
    """Subdivide a parcel polygon into up to grid_n*grid_n clipped WGS84 GeoJSON sub-cells."""
    parcel = shape(geojson_polygon)
    if parcel.is_empty:
        return []
    minx, miny, maxx, maxy = parcel.bounds
    dx = (maxx - minx) / grid_n
    dy = (maxy - miny) / grid_n
    if dx <= 0 or dy <= 0:
        return []

    cells: list[dict] = []
    cid = 0
    for r in range(grid_n):
        for c in range(grid_n):
            rect = box(minx + c * dx, miny + r * dy, minx + (c + 1) * dx, miny + (r + 1) * dy)
            clipped = parcel.intersection(rect)
            if clipped.is_empty:
                continue
            if clipped.geom_type == "MultiPolygon":
                clipped = max(clipped.geoms, key=lambda g: g.area)
            if clipped.geom_type != "Polygon" or clipped.area <= 0:
                continue
            coords = [[round(float(x), 6), round(float(y), 6)] for x, y in clipped.exterior.coords]
            if coords and coords[0] != coords[-1]:
                coords.append(coords[0])
            cent = clipped.centroid
            cells.append(
                {
                    "id": cid,
                    "row": r,
                    "col": c,
                    "centroidLon": round(float(cent.x), 6),
                    "centroidLat": round(float(cent.y), 6),
                    "geometry": {"type": "Polygon", "coordinates": [coords]},
                }
            )
            cid += 1
    return cells


def safe_worldcover_int(val: float | int | None) -> int:
    """Snap a median/mean sampled WorldCover value cleanly to the closest valid ESA class code."""
    if val is None:
        return 30
    v = float(val)
    valid_classes = (10, 20, 30, 40, 50, 60, 80, 95)
    return min(valid_classes, key=lambda k: abs(k - v))
