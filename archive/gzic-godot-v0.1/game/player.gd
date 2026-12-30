extends CharacterBody3D
## Local first-person rig. The node origin is at the player's feet.

signal fell_out

const HEIGHT := 1.81
const EYE_LEVEL := 1.64
const STEP_HEIGHT := 0.36
const WALK_SPEED := 4.6
const RUN_SPEED := 9.2
const FLY_SPEED := 17.0
const FAST_FLY_SPEED := 48.0
const JUMP_SPEED := 5.6
const GRAVITY := 17.0
const MOUSE_RADIANS := 0.00225
const PITCH_LIMIT := deg_to_rad(88.0)
const FALL_LIMIT := -12.0

var camera := Camera3D.new()
var flying := false
var controls_enabled := true:
	set(value):
		controls_enabled = value
		if not value:
			velocity = Vector3.ZERO
			_jump_buffer = 0.0

var _jump_buffer := 0.0
var _eye_offset := 0.0
var _respawn_feet := Vector3.ZERO
var _respawn_yaw := 0.0
var _respawn_pitch := 0.0
var _respawn_flying := false
var _step_hit := KinematicCollision3D.new()


func _ready() -> void:
	var collider := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.height = HEIGHT
	capsule.radius = 0.31
	collider.shape = capsule
	collider.position.y = HEIGHT * 0.5
	add_child(collider)
	floor_snap_length = STEP_HEIGHT + 0.04
	floor_max_angle = deg_to_rad(48.0)
	floor_constant_speed = true
	safe_margin = 0.003
	camera.name = "Eyes"
	camera.position.y = EYE_LEVEL
	camera.fov = 68.0
	camera.near = 0.075
	camera.far = 2400.0
	add_child(camera)
	camera.current = true
	_respawn_feet = global_position
	get_window().focus_exited.connect(_release_mouse)
	if controls_enabled:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


## Compass heading in degrees. North = -Z, east = +X. Positive pitch looks up.
func teleport(pos: Vector3, yaw_degrees: float, pitch_degrees: float = 0.0, airborne: bool = false) -> void:
	_respawn_feet = pos
	_respawn_yaw = yaw_degrees
	_respawn_pitch = pitch_degrees
	_respawn_flying = airborne
	global_position = pos
	rotation.y = -deg_to_rad(yaw_degrees)
	camera.rotation.x = clampf(deg_to_rad(pitch_degrees), -PITCH_LIMIT, PITCH_LIMIT)
	camera.position.y = EYE_LEVEL
	_eye_offset = 0.0
	_jump_buffer = 0.0
	velocity = Vector3.ZERO
	flying = airborne
	reset_physics_interpolation()


func _release_mouse() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	_jump_buffer = 0.0
	velocity = Vector3.ZERO


func _unhandled_input(event: InputEvent) -> void:
	if not controls_enabled:
		return
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		return
	if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		return
	if event is InputEventMouseMotion:
		rotation.y = wrapf(rotation.y - event.screen_relative.x * MOUSE_RADIANS, -PI, PI)
		camera.rotation.x = clampf(camera.rotation.x - event.screen_relative.y * MOUSE_RADIANS, -PITCH_LIMIT, PITCH_LIMIT)
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.physical_keycode:
			KEY_ESCAPE:
				_release_mouse()
				get_viewport().set_input_as_handled()
			KEY_F:
				flying = not flying
				velocity = Vector3.ZERO
				_jump_buffer = 0.0
			KEY_SPACE:
				if not flying:
					_jump_buffer = 0.12


func _physics_process(delta: float) -> void:
	if not controls_enabled or Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		return
	var direction := Vector3(
		float(Input.is_physical_key_pressed(KEY_D)) - float(Input.is_physical_key_pressed(KEY_A)),
		0.0,
		float(Input.is_physical_key_pressed(KEY_S)) - float(Input.is_physical_key_pressed(KEY_W))
	)
	var fast := Input.is_physical_key_pressed(KEY_SHIFT)
	if flying:
		# Fly through scenery for a bird's-eye view; vertical input stays world-aligned.
		direction = camera.global_basis * direction
		direction.y += float(Input.is_physical_key_pressed(KEY_SPACE)) - float(Input.is_physical_key_pressed(KEY_CTRL))
		velocity = direction.limit_length() * (FAST_FLY_SPEED if fast else FLY_SPEED)
		global_position += velocity * delta
	else:
		_walk(global_basis * direction.normalized(), fast, delta)
	if global_position.y < FALL_LIMIT:
		teleport(_respawn_feet, _respawn_yaw, _respawn_pitch, _respawn_flying)
		fell_out.emit()
	# Only ease short changes in ground height; avoid head bob and FOV pumping.
	_eye_offset *= exp(-14.0 * delta)
	camera.position.y = EYE_LEVEL + _eye_offset


func _walk(direction: Vector3, fast: bool, delta: float) -> void:
	var was_grounded := is_on_floor()
	var previous_y := global_position.y
	var target := direction * (RUN_SPEED if fast else WALK_SPEED)
	var horizontal := Vector3(velocity.x, 0.0, velocity.z)
	horizontal = horizontal.move_toward(target, (48.0 if was_grounded else 17.0) * delta)
	velocity.x = horizontal.x
	velocity.z = horizontal.z
	if was_grounded and _jump_buffer > 0.0:
		velocity.y = JUMP_SPEED
		_jump_buffer = 0.0
	else:
		if was_grounded:
			velocity.y = 0.0
		velocity.y = maxf(-40.0, velocity.y - GRAVITY * delta)
		if was_grounded and horizontal.length_squared() > 0.01:
			_try_step(horizontal * delta)
	_jump_buffer = maxf(0.0, _jump_buffer - delta)
	move_and_slide()
	if was_grounded and is_on_floor():
		_eye_offset = clampf(_eye_offset + previous_y - global_position.y, -STEP_HEIGHT, STEP_HEIGHT)


func _try_step(motion: Vector3) -> void:
	if not test_move(global_transform, motion, _step_hit):
		return
	if _step_hit.get_normal().y >= cos(floor_max_angle):
		return
	var lift := Vector3.UP * STEP_HEIGHT
	if test_move(global_transform, lift):
		return
	var raised := global_transform.translated(lift)
	# Probe beyond the capsule's curved toe, but let move_and_slide move the body.
	var probe := motion + motion.normalized() * 0.18
	if test_move(raised, probe):
		return
	if not test_move(raised.translated(probe), -lift, _step_hit):
		return
	if _step_hit.get_normal().y < cos(floor_max_angle):
		return
	var rise := STEP_HEIGHT + _step_hit.get_travel().y
	if rise > 0.01:
		global_position.y += rise
