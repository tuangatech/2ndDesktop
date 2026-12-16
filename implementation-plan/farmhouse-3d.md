# 3D animals for the farm house

Working notes; `docs/` and the DEC log win where they differ. Written on 2026-12-15 (DEC-127). The Mac session built the first steps while the owner was away; they are local branches until the owner has looked.

## Goal

The horses, then the cows and sheep, are 3D meshes that walk with the gait the scene already has. Everything else (the painted farm, the herd's rules, the saved record, the pause, the grade and weather layers) stays as it is.

## How it fits

- `game/gait.js` (the walk) and `game/secondary.js` (head, ear, tail, breath, sway) are pure and know nothing about drawing. `game/animalPose.js` puts them together with the little state that has to be remembered (phase follows the ground covered; how much it walks, how far the head is down and how far the body tips ease in and out). It returns one `Frame` per animal per frame.
- `animalView.js` is the sprite renderer of that frame. `animal3d/` is the mesh renderer of the same frame. Both give the scene the same `{box, update, settle, debug}`.
- The model is in animal units: +x is the nose, y is up, z is toward the viewer, the origin is the middle of the hooves. The view is tilted a little (about 0.15 rad) so the body has depth. The near legs stand at +z and the far legs at -z.
- Skinning on the CPU into dynamic buffers each frame (the tank's crab does the same); two joints per vertex give smooth knees, shoulders and neck. 12 joints: torso, head, ear, tail, four thighs, four shins.
- Depth: the animal's `depth` (0 at the fence, 1 at the bottom) gives its slot in the depth buffer, so the painter order and the depth buffer agree.
- Light: a soft half-Lambert with a few tones, a rim and a belly shade, from a sun direction taken from `timeOfDay`; the grade layer on top still darkens night and weather. The shadow on the ground stays the flat ellipse.

## Steps

1. The pose apart from the drawing (`animalPose.js`), the sprite view uses it. Gate: behaviour unchanged, tests of the pose.
2. The horse shape and skeleton, pure: profile curves, the loft builder, joint matrices from a frame, the skinning. Gate: finite numbers, normals outward, bone lengths equal the rig, hooves touch y = 0 through the whole cycle.
3. The shader, the horse mesh in the scene behind the switch, sun light, depth slot, alpha. Gate: it draws in the built app.
4. Turn through depth when the animal turns, a shadow that follows the sun, looks checked in shots at several hours and weathers.
5. Cow and sheep from their own profiles and rigs; the switch is turned on by the owner, not by this plan.

## Risks

- The flat vector look and 3D can clash: the soft light, the limited tones and the colours of the coats are the same as the sprites'.
- No edge smoothing (the renderer has `antialias: false`, as in DEC-121).
- Memory is tight on Windows (259.6 of 280 MB in desktop mode); the 3D body needs no coat textures, which is expected to pay for the buffers. Measured in step 5.
