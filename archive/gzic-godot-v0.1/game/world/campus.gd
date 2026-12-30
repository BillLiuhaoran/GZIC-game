extends Node3D
## Separate render tiles, shared vegetation and walkable geometry.
const Surface = preload("res://world/campus.gdshader")
const SkyShader = preload("res://world/daylight.gdshader")
var world_material := ShaderMaterial.new()
var light := DirectionalLight3D.new()
var env := Environment.new()

func _add_sky() -> void:
    var we := WorldEnvironment.new()
    var sky_shader := ShaderMaterial.new()
    sky_shader.shader = SkyShader
    env.sky = Sky.new()
    env.sky.sky_material = sky_shader
    env.background_mode = Environment.BG_SKY
    env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color = Color("#d2e5ff")
    env.ambient_light_energy = 0.56
    env.ambient_light_sky_contribution = 0.0
    env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
    env.tonemap_mode = Environment.TONE_MAPPER_ACES
    env.tonemap_exposure = 0.82
    env.tonemap_white = 4.3
    env.fog_enabled = true
    env.fog_light_color = Color("#ddebfa")
    env.fog_density = 0.00063
    env.fog_sky_affect = 0.08
    env.fog_sun_scatter = 0.05
    env.ssao_enabled = true
    env.ssao_radius = 1.85
    env.ssao_intensity = 2.05
    env.ssao_power = 1.3
    env.ssao_light_affect = 0.34
    env.adjustment_enabled = true
    env.adjustment_saturation = 1.09
    we.environment = env
    add_child(we)
    light.light_color = Color("#fff1d7")
    light.light_energy = 1.34
    light.rotation_degrees = Vector3(-48.0,36.5,0.)
    light.shadow_enabled = true
    light.directional_shadow_max_distance = 138.0
    light.directional_shadow_blend_splits = true
    light.shadow_normal_bias = 0.7
    light.shadow_bias = 0.045
    light.shadow_blur = 1.15
    add_child(light)

func _read_mesh(f: FileAccess) -> ArrayMesh:
    var count := f.get_32()
    var arrays := []
    arrays.resize(Mesh.ARRAY_MAX)
    arrays[Mesh.ARRAY_VERTEX] = f.get_buffer(count * 12).to_vector3_array()
    arrays[Mesh.ARRAY_NORMAL] = f.get_buffer(count * 12).to_vector3_array()
    arrays[Mesh.ARRAY_TEX_UV] = f.get_buffer(count * 8).to_vector2_array()
    arrays[Mesh.ARRAY_TEX_UV2] = f.get_buffer(count * 8).to_vector2_array()
    var mesh := ArrayMesh.new()
    mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
    mesh.surface_set_material(0,world_material)
    return mesh

func setup() -> bool:
    _add_sky()
    world_material.shader = Surface
    var f := FileAccess.open("res://world/gzic.bin", FileAccess.READ)
    if f == null or f.get_32() != 0x475A4943:
        return false
    for i in f.get_32():
        var obj := MeshInstance3D.new()
        obj.mesh = _read_mesh(f)
        add_child(obj)
    for variant in f.get_32():
        var veg := _read_mesh(f)
        for group in f.get_32():
            var count := f.get_32()
            var mm := MultiMesh.new()
            mm.transform_format = MultiMesh.TRANSFORM_3D
            mm.mesh = veg
            mm.instance_count = count
            mm.buffer = f.get_buffer(count * 48).to_float32_array()
            var obj := MultiMeshInstance3D.new()
            obj.multimesh = mm
            obj.visibility_range_end = 185.0 if variant <= 1 else (490.0 if variant <= 4 else 880.0)
            obj.visibility_range_end_margin = 20.0
            add_child(obj)
    var body := StaticBody3D.new()
    var collider := CollisionShape3D.new()
    var shape := ConcavePolygonShape3D.new()
    shape.backface_collision = true
    var vertex_count := f.get_32()
    shape.set_faces(f.get_buffer(vertex_count * 12).to_vector3_array())
    collider.shape = shape
    body.add_child(collider)
    var ground := CollisionShape3D.new()
    var floor_shape := BoxShape3D.new()
    floor_shape.size = Vector3(1295.0, 2.0, 1094.0)
    ground.shape = floor_shape
    ground.position = Vector3(-229.,-.92,-477.)
    body.add_child(ground)
    add_child(body)
    var valid := f.get_position() == f.get_length()
    f.close()
    return valid

func quality(low: bool) -> void:
    light.directional_shadow_max_distance = 64.0 if low else 138.0
    env.ssao_enabled = not low
    get_viewport().msaa_3d = Viewport.MSAA_DISABLED if low else Viewport.MSAA_2X
    get_viewport().scaling_3d_scale = .75 if low else 1.0
