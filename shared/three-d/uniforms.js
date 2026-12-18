// The uniforms of a 3D mesh's shader, in the form `Shader.from` takes them (DEC-146). Plain objects, no Pixi import.

export const f32 = (value) => ({ value, type: 'f32' });
export const vec3 = (values) => ({ value: new Float32Array(values), type: 'vec3<f32>' });
