/* Written by tools/draper/make-bodice.mjs from the same draft as bodice.json. Do not edit. */
export default {
  "format": "draper",
  "version": 1,
  "name": "Basic bodice",
  "units": "cm",
  "notes": "Close-fitting bodice block, front and back, to the waist. No sleeve. Bust ease 8 cm, waist ease 4 cm.",
  "measurements": { "bust": 88, "waist": 68, "back_length": 41, "front_length": 43, "shoulder": 12.6 },
  "pieces": {
    "front": {
      "name": "Front",
      "fabric": "main",
      "cut": 1,
      "fold": "centre_front",
      "sa": 1.5,
      "place": [0, 0],
      "points": {
        "cf_neck": [0, 7.5], "neck_point": [6.8, 0], "shoulder_tip": [18.682, 4.194], "underarm": [24.5, 22], "side_waist": [23.5, 41.5],
        "dart_side": [11.7, 43], "dart_centre": [6.7, 43], "cf_waist": [0, 43], "bust_point": [9.2, 27]
      },
      "edges": [
        { "id": "neck", "from": "cf_neck", "to": "neck_point", "curve": [[4, 7.5], [6.6, 4.4]], "sa": 1 },
        { "id": "shoulder", "from": "neck_point", "to": "shoulder_tip" },
        {
          "id": "armhole",
          "from": "shoulder_tip",
          "to": "underarm",
          "curve": [[15.9, 12.3], [17.6, 21.6]],
          "sa": 1,
          "notches": [{ "id": "fa1", "at": 14 }]
        },
        { "id": "side", "from": "underarm", "to": "side_waist", "notches": [{ "id": "fs1", "at": 10 }] },
        { "id": "waist_side", "from": "side_waist", "to": "dart_side", "curve": [[20, 41.32], [15, 43]] },
        { "id": "waist_mouth", "from": "dart_side", "to": "dart_centre" },
        { "id": "waist_centre", "from": "dart_centre", "to": "cf_waist" },
        { "id": "centre_front", "from": "cf_waist", "to": "cf_neck" }
      ],
      "darts": [
        { "id": "waist_dart", "edge": "waist_mouth", "apex": "bust_point" }
      ],
      "grain": [[2.5, 36], [2.5, 14]],
      "lines": [{ "id": "lengthen", "kind": "lengthen", "a": [0, 33], "b": [23.9359, 33] }]
    },
    "back": {
      "name": "Back",
      "fabric": "main",
      "cut": 2,
      "mirror": true,
      "sa": 1.5,
      "place": [31, 2.2],
      "points": {
        "cb_neck": [0, 0], "neck_point": [7.2, -2.2], "shoulder_tip": [19.523, 1.941], "underarm": [23.5, 21], "side_waist": [22.5, 40.5],
        "dart_side": [12.6, 41], "dart_centre": [9.2, 41], "cb_waist": [1.5, 41], "shoulder_blade": [10.9, 24]
      },
      "edges": [
        { "id": "neck", "from": "cb_neck", "to": "neck_point", "curve": [[4, 0], [6.4, -0.6]], "sa": 1 },
        { "id": "shoulder", "from": "neck_point", "to": "shoulder_tip" },
        {
          "id": "armhole",
          "from": "shoulder_tip",
          "to": "underarm",
          "curve": [[17.2, 10], [17.6, 20.6]],
          "sa": 1,
          "notches": [{ "id": "ba1", "at": 13 }, { "id": "ba2", "at": 13.8 }]
        },
        { "id": "side", "from": "underarm", "to": "side_waist", "notches": [{ "id": "bs1", "at": 10 }] },
        { "id": "waist_side", "from": "side_waist", "to": "dart_side", "curve": [[19.5, 40.35], [16, 41]] },
        { "id": "waist_mouth", "from": "dart_side", "to": "dart_centre" },
        { "id": "waist_centre", "from": "dart_centre", "to": "cb_waist" },
        { "id": "centre_back", "from": "cb_waist", "to": "cb_neck" }
      ],
      "darts": [
        { "id": "waist_dart", "edge": "waist_mouth", "apex": "shoulder_blade" }
      ],
      "grain": [[4, 34], [4, 12]],
      "lines": [{ "id": "lengthen", "kind": "lengthen", "a": [1.2073, 33], "b": [22.8846, 33] }]
    }
  },
  "seams": [
    {
      "id": "shoulder",
      "a": [{ "piece": "front", "edges": ["shoulder"], "start": "neck_point" }],
      "b": [{ "piece": "back", "edges": ["shoulder"], "start": "neck_point" }],
      "ease": 0.4
    },
    {
      "id": "side",
      "a": [{ "piece": "front", "edges": ["side"], "start": "underarm" }],
      "b": [{ "piece": "back", "edges": ["side"], "start": "underarm" }],
      "notches": [["fs1", "bs1"]]
    },
    {
      "id": "centre_back",
      "a": [{ "piece": "back", "edges": ["centre_back"], "start": "cb_neck" }],
      "b": "mirror",
      "note": "A woven bodice this close needs an opening. Leave this seam open and close it with hooks and eyes."
    }
  ],
  "finishes": [
    {
      "id": "neckline",
      "method": "bind or face",
      "runs": [{ "piece": "front", "edges": ["neck"], "start": "cf_neck" }, { "piece": "back", "edges": ["neck"], "start": "neck_point" }]
    },
    {
      "id": "armhole",
      "method": "bind or face",
      "runs": [{ "piece": "front", "edges": ["armhole"], "start": "underarm" }, { "piece": "back", "edges": ["armhole"], "start": "shoulder_tip" }]
    },
    {
      "id": "waist",
      "method": "hem, or join a skirt",
      "runs": [
        { "piece": "front", "edges": ["waist_centre", "waist_side"], "start": "cf_waist" },
        { "piece": "back", "edges": ["waist_side", "waist_centre"], "start": "side_waist" }
      ]
    }
  ]
};
