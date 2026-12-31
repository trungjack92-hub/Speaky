"""Style and conservative cross-card packing for the V6.4 visual engine."""
import hashlib
import json

STYLE = (
    "Professional hand-drawn educational sketch, charcoal-black graphite and fine ink outlines, "
    "light pencil hatching for depth, restrained muted teal, ochre and neutral watercolor wash, "
    "subtle warm-white paper. Clear large readable subjects, uncluttered composition, realistic "
    "proportions and accurate anatomy. Not a stock photograph, photorealistic render, cartoon "
    "caricature or 3D render. All supplied scene descriptions specify content only: even if "
    "they say photograph or realistic photo, render them as this drawing style. "
    "Do not draw English or Vietnamese captions, lettering, logos or decorative text."
)
NAMESPACE = "target-anchor-v64-drawing-sketch-v1"
MAX_CELLS = 4


def pack(groups):
    """First-fit contiguous whole-card groups; no splitting a contrast sequence."""
    bins = []
    for group in groups:
        size = len(group[2])
        if not 1 <= size <= MAX_CELLS:
            raise ValueError("Invalid drawing group")
        for bucket in bins:
            if sum(len(item[2]) for item in bucket) + size <= MAX_CELLS:
                bucket.append(group)
                break
        else:
            bins.append([group])
    return bins


def sheet_key(groups):
    return hashlib.sha256(json.dumps(
        [NAMESPACE, [group[0] for group in groups]], separators=(",", ":")
    ).encode()).hexdigest()


def cells(groups):
    """Transient labels for the renderer only; never mutate a lesson/plan."""
    return [dict(tile, _drawing_group=number)
            for number, group in enumerate(groups, 1) for tile in group[2]]
