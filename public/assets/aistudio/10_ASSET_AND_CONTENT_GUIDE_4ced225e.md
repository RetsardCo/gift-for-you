# 10 --- Asset and Content Guide

## Art direction

Warm paper/ivory, deep Christmas red, forest green, muted brass/gold,
ink charcoal; optional midnight blue theme. Use design tokens
consistently.

## 3D asset list

**MVP:** closed/open envelope, closed/open parcel, ribbon/bow, wax seal,
postage stamp, address label, small star ornament. **Later:** package
variants, snow globe, tree ornament, candle, confetti, floating photo
frames and virtual gifts.

## Modeling requirements

Clean silhouettes; modest geometry; restrained PBR materials; baked
lighting where practical; sensible pivots; consistent object/material
names; export GLB; test on integrated GPU and mid-range phone; maintain
2D fallback.

## Animation

Envelope flap opens on hinge; seal cracks/lifts/fades; ribbon unwrap can
be staged rather than simulated; parcel lid opens without clipping;
letter slides out and unfolds; subtle camera movement; total default
reveal 3--6 seconds; always skippable; reduced-motion alternative.

## Project asset targets (not platform guarantees)

-   Initial 3D scene aim below 2 MB compressed.
-   Hero GLB aim below 1 MB if quality permits.
-   Small props usually 512--1024 px textures.
-   Lazy-load themes and 3D.
-   Use KTX2/Basis or Draco/Meshopt only if pipeline and runtime are
    tested.

## Typography

One expressive display face, one readable body face, optional
handwritten accent only for short signatures. Verify webfont licenses.
Never use script fonts for long body text.

## Sound

Optional ambience and properly licensed instrumental audio; sender voice
recording; recipient-controlled playback; mute/volume controls; no
forced autoplay. Do not assume commercial music previews are embeddable
or free.

## Copy

Inclusive language for partners, family, friends and colleagues. Do not
assume romance. Do not promise secrecy against the sender or compromised
devices.

## Licensing

Prefer original Blender assets or properly licensed packs. Maintain
`ASSET_LICENSES.md` with source, creator, license, attribution and
modifications. Do not scrape Boxsan assets or use copyrighted
characters/logos without permission.
