extends CanvasLayer
## The main scene owns input shortcuts, pausing and travel. The HUD only sends
## pointer requests, so the keyboard and the on-screen guide share one state.

signal selected(index: int)
signal resume_requested
signal quit_requested

const PLACES := [
	"E3 图书馆", "礼仪广场", "南门", "红砖拱廊", "曲水步桥",
	"滨水花园", "双创中心", "运动场", "校园鸟瞰"
]
const DIRECTIONS := ["北", "东北", "东", "东南", "南", "西南", "西", "西北"]
const WALK_KEYS := [["WASD", "行走"], ["Shift", "加速"], ["空格", "跳跃"], ["F", "飞行"], ["M", "导览"], ["H", "隐藏"]]
const AIR_KEYS := [["WASD", "移动"], ["Shift", "加速"], ["空格", "上升"], ["Ctrl", "下降"], ["F", "步行"], ["M", "导览"], ["H", "隐藏"]]
const CREDITS := "模型 Geezer565 / 云游华园 · CC BY 4.0　地图数据 © OpenStreetMap contributors"
const GUIDE_SIZE := Vector2(674.0, 482.0)
const INK := Color("#102d2a")
const PANEL := Color("#0a2624d9")
const GOLD := Color("#f3ce87")
const WHITE := Color("#f6f9f5")
const SOFT := Color("#b8cfca")
const HAIRLINE := Color("#d7ebe32e")

var _canvas := Control.new()
var _font := SystemFont.new()
var _bold := SystemFont.new()
var _place := "广州国际校区"
var _yaw := 0.0
var _in_air := false
var _menu := false
var _hidden := false
var _hover := -1
var _pressed := -1
var _scale := 1.0
var _extent := Vector2(1440.0, 810.0)
var _boxes: Dictionary = {}


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	var families := PackedStringArray(["Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", "PingFang SC", "SimHei"])
	_font.font_names = families
	_bold.font_names = families
	_bold.font_weight = 650
	_canvas.name = "CampusGuide"
	_canvas.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_canvas)
	_canvas.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_canvas.draw.connect(_paint)
	_canvas.gui_input.connect(_pointer)
	_canvas.mouse_exited.connect(_clear_hover)
	_canvas.resized.connect(_layout)
	_layout()


func _layout() -> void:
	_scale = maxf(0.01, minf(_canvas.size.x / 1440.0, _canvas.size.y / 810.0))
	_extent = _canvas.size / _scale
	_boxes.clear()
	_canvas.queue_redraw()


func update_state(place: String, heading: float, flying: bool, menu_open: bool, minimal: bool) -> void:
	var yaw := snappedf(fposmod(heading, 360.0), 0.05)
	if _place == place and _yaw == yaw and _in_air == flying and _menu == menu_open and _hidden == minimal:
		return
	_place = place
	_yaw = yaw
	_in_air = flying
	_hidden = minimal
	if _menu != menu_open:
		_menu = menu_open
		_canvas.mouse_filter = Control.MOUSE_FILTER_STOP if _menu else Control.MOUSE_FILTER_IGNORE
		_clear_hover()
		if _menu:
			_set_hover(_hit_test(_canvas.get_local_mouse_position() / _scale))
	_canvas.queue_redraw()


func _paint() -> void:
	if _menu:
		_paint_guide()
	elif not _hidden:
		_paint_location()
		_paint_compass()
		_paint_shortcuts()
		_dot(_extent * 0.5, 3.4, Color("#0a1a1a80"))
		_dot(_extent * 0.5, 2.0, WHITE)


func _paint_location() -> void:
	_box(Rect2(24, 24, 242, 76), PANEL, 11, HAIRLINE)
	# An abstract colonnade echoes the library's sloping red fins.
	for i in range(5):
		var x := 41.0 + i * 6.0
		_line(Vector2(x, 47.0), Vector2(x + 4.0, 75.0), GOLD, 3.0)
	_line(Vector2(38, 44), Vector2(67, 44), GOLD, 1.6)
	_line(Vector2(42, 78), Vector2(71, 78), GOLD, 1.6)
	_label("G Z I C   /   广 州 国 际 校 区", Vector2(88, 47), 11, SOFT, false, true)
	_label(_place, Vector2(87, 73), 22, WHITE, false, true)


func _paint_compass() -> void:
	var center := _extent.x - 154.0
	_box(Rect2(center - 130, 24, 260, 68), PANEL, 11, HAIRLINE)
	var start := floori((_yaw - 46.0) / 5.0)
	for i in range(start, start + 21):
		var angle := i * 5
		var x := center + (angle - _yaw) * 2.55
		var distance := absf(x - center)
		if distance > 113:
			continue
		var alpha := clampf((119.0 - distance) / 22.0, 0.0, 1.0)
		var major := angle % 45 == 0
		var tick_color := Color(WHITE, alpha if major else 0.54 * alpha)
		_line(Vector2(x, 58), Vector2(x, 49 if major else (51 if angle % 15 == 0 else 54)), tick_color, 1.3)
		if major:
			_label(DIRECTIONS[posmod(roundi(i / 9.0), 8)], Vector2(x, 39), 12, tick_color, true, true)
	var arrow := PackedVector2Array([
		Vector2(center, 56) * _scale, Vector2(center + 4, 63) * _scale, Vector2(center - 4, 63) * _scale
	])
	_canvas.draw_colored_polygon(arrow, GOLD)
	_label("%03d°" % (roundi(_yaw) % 360), Vector2(center, 76), 14, GOLD, true, true)


func _paint_shortcuts() -> void:
	var keys := AIR_KEYS if _in_air else WALK_KEYS
	var widths: Array[float] = []
	var total := 32.0
	for pair in keys:
		var key_width := maxf(24.0, _bold.get_string_size(pair[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x + 15.0)
		widths.append(key_width)
		total += key_width + 37.0
	total += (keys.size() - 1) * 17.0
	var x := (_extent.x - total) * 0.5
	var y := _extent.y - 45.0
	_box(Rect2(x, y - 22, total, 44), PANEL, 10, HAIRLINE)
	x += 16.0
	for i in range(keys.size()):
		var width := widths[i]
		_box(Rect2(x, y - 12, width, 24), Color("#edf8f012"), 5, Color("#eaf8ee54"))
		_label(keys[i][0], Vector2(x + width * 0.5, y), 12, WHITE, true, true)
		_label(keys[i][1], Vector2(x + width + 8, y), 14, WHITE)
		x += width + 54.0


func _button_rect(index: int) -> Rect2:
	var origin := (_extent - GUIDE_SIZE) * 0.5
	if index < 9:
		var offset := Vector2(28 + (index % 3) * 210, 117 + floori(index / 3.0) * 74)
		return Rect2(origin + offset, Vector2(198, 62))
	if index == 9:
		return Rect2(origin + Vector2(28, 363), Vector2(404, 51))
	return Rect2(origin + Vector2(444, 363), Vector2(202, 51))


func _paint_guide() -> void:
	var origin := (_extent - GUIDE_SIZE) * 0.5
	_canvas.draw_rect(Rect2(Vector2.ZERO, _canvas.size), Color("#06141270"))
	_box(Rect2(origin, GUIDE_SIZE), Color("#0c2726f7"), 19, Color("#a1cabf55"))
	_label("G Z I C     /     广 州 国 际 校 区", origin + Vector2(29, 33), 12, GOLD, false, true)
	_label("校园导览", origin + Vector2(27, 73), 30, WHITE, false, true)
	_label("点击地点或按数字键 1 – 9 前往", origin + Vector2(431, 77), 14, SOFT)
	for i in range(9):
		var rect := _button_rect(i)
		var active := _hover == i or _pressed == i
		var current: bool = PLACES[i] == _place
		var fill := Color("#2e5751") if active else Color("#1a3937")
		_box(rect, fill, 9, GOLD if active else HAIRLINE)
		var pt := rect.position
		_box(Rect2(pt + Vector2(15, 18), Vector2(26, 26)), Color("#f3ce8715"), 5, Color("#f3ce8755"))
		_label(str(i + 1), pt + Vector2(28, 31), 14, GOLD, true, true)
		_label(PLACES[i], pt + Vector2(54, 31), 17, WHITE, false, true)
		if current:
			_dot(pt + Vector2(181, 31), 3.3, GOLD)
	var resume := _button_rect(9)
	var leave := _button_rect(10)
	_box(resume, Color("#ffe3ad") if _hover == 9 else GOLD, 9)
	_label("继续漫游", resume.get_center(), 17, INK, true, true)
	_box(leave, Color("#2e5751") if _hover == 10 else Color("#173230"), 9, SOFT if _hover == 10 else HAIRLINE)
	_label("退出游戏", leave.get_center(), 16, WHITE, true)
	_label(CREDITS, origin + Vector2(GUIDE_SIZE.x * 0.5, 448), 12, SOFT, true)


func _hit_test(point: Vector2) -> int:
	for i in range(11):
		if _button_rect(i).has_point(point):
			return i
	return -1


func _set_hover(index: int) -> void:
	if _hover == index:
		return
	_hover = index
	_canvas.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND if index >= 0 else Control.CURSOR_ARROW
	_canvas.queue_redraw()


func _clear_hover() -> void:
	_pressed = -1
	_set_hover(-1)


func _pointer(event: InputEvent) -> void:
	if not _menu or not event is InputEventMouse:
		return
	var hit := _hit_test((event as InputEventMouse).position / _scale)
	_set_hover(hit)
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		var clicked: bool = hit >= 0 and not event.pressed and hit == _pressed
		_pressed = hit if event.pressed else -1
		_canvas.queue_redraw()
		if clicked:
			if hit < 9:
				selected.emit(hit)
			elif hit == 9:
				resume_requested.emit()
			else:
				quit_requested.emit()


func _box(rect: Rect2, fill: Color, radius: int, outline: Color = Color.TRANSPARENT) -> void:
	var key := "%s_%s_%d" % [fill.to_html(), outline.to_html(), radius]
	if not _boxes.has(key):
		var style := StyleBoxFlat.new()
		style.bg_color = fill
		style.set_corner_radius_all(roundi(radius * _scale))
		if outline.a > 0.0:
			style.border_color = outline
			style.set_border_width_all(maxi(1, roundi(_scale)))
		_boxes[key] = style
	_canvas.draw_style_box(_boxes[key], Rect2(rect.position * _scale, rect.size * _scale))


func _label(text: String, point: Vector2, size: int, color: Color, center: bool = false, bold: bool = false) -> void:
	var face := _bold if bold else _font
	var pixels := maxi(1, roundi(size * _scale))
	var pos := point * _scale
	if center:
		pos.x -= face.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels).x * 0.5
	pos.y += (face.get_ascent(pixels) - face.get_descent(pixels)) * 0.5
	_canvas.draw_string(face, pos.round(), text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, color)


func _line(a: Vector2, b: Vector2, color: Color, width: float) -> void:
	_canvas.draw_line(a * _scale, b * _scale, color, width * _scale, true)


func _dot(center: Vector2, radius: float, color: Color) -> void:
	_canvas.draw_circle(center * _scale, radius * _scale, color, true, -1.0, true)
