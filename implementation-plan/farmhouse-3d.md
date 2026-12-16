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

## Where it stands (2026-12-15, end of the Mac session's run)

Five local branches, each on the one before (nothing pushed; the Windows session opens the PRs): `farm3d-1-pose`, `farm3d-2-horse-shape`, `farm3d-3-horse-body`, `farm3d-4-look`, `farm3d-5-herd`.

- Step 4: the animal turns about its feet through the depth in 0.6 s when the scene flips the box (the scene's mirror is undone on the mesh and done in the shader, half way through the turn); the shadow shifts away from the sun, is longer when the sun is low and fainter under cloud; the horse has a mane along the neck, bigger ears and thicker shins.
- Step 5: `quadruped.js` (the barrel and the legs, shared; the horse's output is byte for byte the same as before the move), `cowShape.js`, `sheepShape.js` (a cluster of wool puffs, a dark head). The cow's patches are painted by the shader on the rest position (two cows, patches mirrored), so no texture is made for any 3D animal.
- Memory (Mac, `measure:switch`, 15 s settled, farm house): flat 332 MB, 3D 345 MB (Tab +11, GPU +1). The first reading of a run is sometimes 80 MB high in the GPU line, with and without 3D. Work per frame 1.2 ms flat, 3 ms with 3D (CPU skinning of seven animals). Windows was not measured; at 259.6 of 280 MB the +13 MB is close: measure there before the switch goes on.
- The switch is still off by default. Not done: the barn, house, trees and truck (still painted), a real turn in the e2e (only the yaw range is checked), pictures of the other weathers at night, the cow's horns and the sheep's face.
- Step 6 (`farm3d-6-heading`, DEC-128): a free heading. `roam` returns `heading` beside `facing`; `animalsAt` overrides it for the hay and the barn; `Animal3D` turns to it at 3.2 rad/s and the shader rotates the mesh about y with no mirror, with near and far leg shading per vertex (`aLeg`). Not done: the turn is checked by unit tests of the heading and a range check in the e2e, not by a picture over time.
- Step 7 (DEC-129): the hay is a 3D heap (`hayShape.js`, `Hay3D.js`) and the 3D horse is 1.3 times bigger. The cow got flat leaf ears and a tail with one smooth tuft. The field rules still use the flat sizes, so a bigger horse can stand a little closer to a cow than the rules intend.
