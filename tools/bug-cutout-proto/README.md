# Wing cutout prototype (Dec 22)

The code behind the four-direction cutout review. Not shipped; nothing on the site imports it.

- `bug-cutouts.js`: plans the holes of one wing in planform mm. Styles `organic`, `ground`, `hybrid`.
- `bug-cdt.js`: constrained Delaunay triangulation of a polygon with holes. The shipped ear clipper fails on one wing-sized
  polygon with this many holes.
- `geometry.patch`: how both plug into `bug-geometry.js` (base `d1488c9`). The holes go through the existing frame, rounded
  edge, junction blend and both exporters.
- `walls.mjs`: wall and hole widths, triangle counts.

To rebuild, from the repo root:

    cd tools/bug-cutout-proto && mkdir build && echo '{"type":"module"}' > build/package.json
    cp ../../bug*.js ../../bug.html ../../tokens.css bug-cutouts.js bug-cdt.js build/
    (cd build && patch -p1 < ../geometry.patch)
    node walls.mjs hybrid

Known limits: it builds each bug twice and uses globals to learn the other wings' outlines; it takes 3 to 7 s a bug; one wall
measured 0.91 mm (organic, default hindwing, at a scallop); library #9 fails gate clause E3 on 4 rim points.
