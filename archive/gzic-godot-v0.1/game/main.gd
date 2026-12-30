extends Node3D

const World = preload("res://world/campus.gd")
const Walker = preload("res://player.gd")
const Guide = preload("res://hud.gd")
# x, ground height, z; compass heading, pitch and motion mode.
const STOPS := [
    [Vector3(0, .18, -184), 0., 7.5, false],
    [Vector3(0, .18, -131), 0., 5., false],
    [Vector3(-19, .18, 31), -21.8, 1., false],
    [Vector3(-176, .23,-167), 3., 6.6, false],
    [Vector3(-60.22,.22,-424), 0., 1.8, false],
    [Vector3(-13,.24,-432), -60.16, 1.4, false],
    [Vector3(0,.23,-492), -3.15, 7.8, false],
    [Vector3(-115.57,.2,-827.51), -3.1, 1., false],
    [Vector3(-170,570,195), 5.,-47., true]
]
var campus := World.new()
var rig := Walker.new()
var hud := Guide.new()
var menu := false
var hide_ui := false
var low := false
var last_stop := 0
var active := false
var testing := false

func _ready() -> void:
    var start := Time.get_ticks_msec()
    var args := OS.get_cmdline_user_args()
    testing = args.has("--check") or args.has("--photos")
    add_child(campus)
    if not campus.setup():
        push_error("Missing or invalid world/gzic.bin")
        get_tree().quit(1)
        return
    rig.controls_enabled = not testing
    add_child(rig)
    add_child(hud)
    hud.selected.connect(_visit)
    hud.resume_requested.connect(_set_menu.bind(false))
    hud.quit_requested.connect(get_tree().quit)
    get_window().focus_exited.connect(_lost_focus)
    _visit(0)
    active = true
    print("GZIC ready: ", Time.get_ticks_msec()-start, " ms")
    if testing:
        _verify.call_deferred(args.has("--photos"))

func _lost_focus() -> void:
    if active and not testing:
        _set_menu(true)

func _set_menu(show: bool) -> void:
    menu = show
    rig.controls_enabled = not menu and not testing
    if not testing:
        Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if menu else Input.MOUSE_MODE_CAPTURED

func _visit(index: int) -> void:
    if index < 0 or index >= STOPS.size(): return
    last_stop = index
    var s: Array = STOPS[index]
    rig.teleport(s[0],s[1],s[2],s[3])
    _set_menu(false)

func _input(event: InputEvent) -> void:
    if not active or not event is InputEventKey or not event.pressed or event.echo: return
    var k: int = event.physical_keycode if event.physical_keycode else event.keycode
    if k >= KEY_1 and k <= KEY_9:
        _visit(k-KEY_1)
    elif k == KEY_M or k == KEY_ESCAPE:
        _set_menu(not menu)
    elif k == KEY_H:
        hide_ui = not hide_ui
    elif k == KEY_R:
        _visit(last_stop)
    elif k == KEY_F11:
        var full := get_window().mode == Window.MODE_FULLSCREEN
        get_window().mode = Window.MODE_WINDOWED if full else Window.MODE_FULLSCREEN
    elif k == KEY_F2:
        low = not low
        campus.quality(low)
    else: return
    get_viewport().set_input_as_handled()

func _nearby() -> String:
    var p := rig.position
    if p.y > 95.: return Guide.PLACES[8]
    var name_here := "教学区" if p.z > -440. else "书院区"
    var dist := 155.0
    if p.x < -330.: name_here = "学院街区"
    for i in 8:
        var target: Vector3 = STOPS[i][0]
        if i == 0: target.z = -252.
        if i == 4: target.z = -452.
        var d := Vector2(p.x-target.x,p.z-target.z).length()
        if i == 0 and absf(p.x)<55. and p.z< -159. and p.z > -367.: d=0.
        if i == 4 and absf(p.x+60.22)<7. and p.z< -418. and p.z > -487.: d=0.
        if d < dist:
            dist = d
            name_here = Guide.PLACES[i]
    return name_here

func _process(_delta: float) -> void:
    if active:
        hud.update_state(_nearby(), -rig.rotation_degrees.y, rig.flying, menu, hide_ui)
        campus.env.fog_density = lerpf(.00063, .000145, clampf(rig.position.y/350.,0.,1.))

func _verify(photos: bool) -> void:
    var errors := 0
    await get_tree().physics_frame
    for i in 9:
        _visit(i)
        for tick in 12:
            await get_tree().physics_frame
            if i != 8: rig._walk(Vector3.ZERO,false,1./90.)
        var foot := rig.global_position
        if i!=8 and (not rig.is_on_floor() or foot.y < 0. or foot.y > 1.):
            errors += 1
        print("LANDMARK ",i+1," ",foot," floor=",rig.is_on_floor())
        if photos:
            await _photo(str(i+1))
            if i == 0 or i == 4:
                var begin := Time.get_ticks_usec()
                for frame in 36: await RenderingServer.frame_post_draw
                print("render sample ",i+1," ms/frame ",(Time.get_ticks_usec()-begin)/36000.0,
                    " triangles ",Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
    if photos:
        _visit(0)
        _key(KEY_M)
        if not menu: errors += 1
        await _photo("menu")
        var target := get_viewport().get_visible_rect().size * .5 + Vector2(-1,-20)
        for down in [true,false]:
            var click := InputEventMouseButton.new()
            click.button_index = MOUSE_BUTTON_LEFT
            click.pressed = down
            click.position = target
            get_viewport().push_input(click, true)
            await get_tree().process_frame
        print("menu selection ",last_stop+1)
        if menu or last_stop != 4: errors += 1
        _key(KEY_9)
        if not rig.flying or last_stop != 8: errors += 1
        _key(KEY_1)
        if rig.flying or last_stop != 0: errors += 1
    else:
        for i in [0,4,5]:
            _visit(i)
            for tick in 780:
                await get_tree().physics_frame
                rig._walk(Vector3.FORWARD,true,1./90.)
            print("ROUTE ",i+1," end ",rig.position," grounded=",rig.is_on_floor())
            if i==0 and (rig.position.z > -255. or rig.position.y < 4.2): errors+=1
            if i==4 and rig.position.z > -492.:errors+=1
            if i==5 and rig.position.z < -440.:errors+=1
    print("CHECK FINISHED, failures=",errors)
    get_tree().quit(0 if errors==0 else 2)

func _key(code: Key) -> void:
    var event := InputEventKey.new()
    event.pressed = true
    event.physical_keycode = code
    get_viewport().push_input(event, true)

func _photo(id: String) -> void:
    for i in 5: await RenderingServer.frame_post_draw
    var result := get_viewport().get_texture().get_image().save_png(ProjectSettings.globalize_path("res://../.work/view_"+id+".png"))
    print("PHOTO ",id," result=",result)
