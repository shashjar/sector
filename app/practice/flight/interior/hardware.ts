import { BoxGeometry, CapsuleGeometry, ExtrudeGeometry, Group, LatheGeometry, MathUtils, Shape, TorusGeometry, Vector2 } from "three";
import type { PhysicalControls } from "@/lib/practice/flight/interior/seat";
import type { Hardware } from "@/lib/practice/flight/reach/contact";
import { Casting, freeGeometry, satin } from "./metalwork";

const rubber = 0x151a1e, ebony = 0x252b2e, satinBlack = 0x373e43;
const chrome = 0xc2c7c7, steel = 0x788084, red = 0xb53229, ivory = 0xe8e6d8;

function grip(rim: Casting, x: number) {
  // Slightly narrowed hand grip with raised collars and a stitched back.
  const contour = [[0, -55], [8, -53], [13, -48], [15, -40], [15, -31],
    [14.3, -27], [14.2, 0], [14.8, 18], [14.15, 54], [15, 72], [15, 90],
    [13, 98], [8, 103], [0, 105]].map(([radius, height]) => new Vector2(radius / 1000, height / 1000));
  rim.piece(0x202426, new LatheGeometry(contour, 24), [x, 0, 0]);
  for (const y of [-0.032, -0.027, 0.069, 0.074]) rim.drum(ebony, 0.0153, 0.002, [x, y, 0], "y");
  rim.drum(steel, 0.0152, 0.001, [x, 0.0753, 0], "y");
  for (let i = 0; i < 10; i++) {
    rim.box(0x62605a, [0.0013, 0.0028, 0.0018], [x, 0.014 + i * 0.005, 0.014]);
  }
  rim.drum(steel, 0.0123, 0.004, [0.115 * Math.sign(x), 0, 0], "x");
}

function scalloped(radius: number, lobes: number, depth: number) {
  const contour = new Shape();
  for (let i = 0; i <= lobes * 8; i++) {
    const a = 2 * Math.PI * i / (lobes * 8);
    const r = radius * (0.89 + 0.1 * Math.sin(lobes * a));
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i) contour.lineTo(x, y);
    else contour.moveTo(x, y);
  }
  return new ExtrudeGeometry(contour, {
    depth: depth - 0.002, bevelSegments: 1, bevelSize: 0.001, bevelThickness: 0.001,
  }).translate(0, 0, 0.001 - depth / 2);
}

// All dimensions in meters. Right/up/aft in cabin coordinates. No local
// latches, motion model, audio or command path. Follow the supplied settings.
export function createHardware() {
  const group = new Group(), finish = satin(), fixed = new Casting();

  const rim = new Casting();
  rim.drum(ebony, 0.012, 0.27, [0, 0, 0], "x");
  grip(rim, -0.135);
  grip(rim, 0.135);
  rim.drum(ebony, 0.028, 0.035, [0, 0, 0]);
  rim.drum(steel, 0.024, 0.002, [0, 0, 0.018]);
  rim.drum(rubber, 0.0225, 0.002, [0, 0, 0.020]);
  for (const sign of [-1, 1]) {
    rim.piece(ivory, new CapsuleGeometry(0.0014, 0.013).rotateZ(-sign * 1.22), [sign * 0.007, 0, 0.021]);
  }
  rim.drum(steel, 0.009, 0.005, [-0.135, 0.09, 0.014]);
  const wheel = rim.join(group, finish, "Yoke", [-0.28, 1.08, -0.33]);
  const button = new Casting();
  button.drum(red, 0.0064, 0.005, [0, 0, 0]);
  const ptt = button.join(group, finish, "Transmit button", [-0.135, 0.09, 0.018]);
  wheel.add(ptt);
  const shaftBody = new Casting();
  shaftBody.drum(0x666f73, 0.014, 1, [0, 0, 0]);
  const shaft = shaftBody.join(group, finish, "Yoke shaft", [-0.28, 1.08, -0.44]);
  fixed.drum(rubber, 0.023, 0.016, [-0.28, 1.08, -0.553]);
  fixed.drum(ebony, 0.018, 0.007, [-0.28, 1.08, -0.543]);

  const pedals = [-0.39, -0.17].map((x, index) => {
    const shoe = new Casting();
    shoe.box(0x5a6265, [0.104, 0.134, 0.012], [0, 0, 0], 0.005);
    for (let i = -3; i <= 3; i++) shoe.box(rubber, [0.094, 0.010, 0.005], [0, i * 0.017, 0.008], 0.002);
    shoe.drum(ebony, 0.009, 0.117, [0, -0.057, -0.012], "x");
    fixed.box(ebony, [0.035, 0.142, 0.13], [x, 0.55, -0.574], 0.006);
    return shoe.join(group, finish, index ? "Right pedal" : "Left pedal", [x, 0.66, -0.55]);
  });

  const rockers = (["battery", "alternator", "avionics"] as const).map((id, i) => {
    const x = -0.49 + 0.06 * i;
    fixed.box(rubber, [0.034, 0.037, 0.01], [x, 0.99, -0.534], 0.003);
    const key = new Casting();
    key.box(i === 2 ? ivory : red, [0.024, 0.028, 0.009], [0, 0, 0], 0.002);
    const ink = i === 2 ? rubber : ivory;
    key.box(ink, [0.0015, 0.006, 0.001], [0, 0.006, 0.0045]);
    key.piece(ink, new TorusGeometry(0.003, 0.00065, 5, 16), [0, -0.005, 0.0045]);
    return { id, mesh: key.join(group, finish, id, [x, 0.99, -0.525]) };
  });

  const ignition = new Casting();
  fixed.drum(ebony, 0.021, 0.013, [-0.28, 0.99, -0.533]);
  fixed.drum(chrome, 0.017, 0.008, [-0.28, 0.99, -0.523]);
  ignition.drum(steel, 0.012, 0.008, [0, 0, 0]);
  ignition.box(ebony, [0.006, 0.027, 0.028], [0, 0, 0.014], 0.002);
  ignition.box(ivory, [0.002, 0.008, 0.001], [0, 0.006, 0.028]);
  const key = ignition.join(group, finish, "Ignition", [-0.28, 0.99, -0.515]);

  function pushPull(x: number, name: string, grip: Casting) {
    fixed.drum(rubber, 0.016, 0.01, [x, 0.99, -0.535]);
    fixed.drum(steel, 0.012, 0.012, [x, 0.99, -0.529]);
    // The stem moves into the panel as the grip approaches its forward stop.
    grip.drum(chrome, 0.006, 0.09, [0, 0, -0.045]);
    return grip.join(group, finish, name, [x, 0.99, 0]);
  }
  const handle = new Casting();
  handle.box(ebony, [0.055, 0.014, 0.018], [0, 0, 0], 0.004);
  handle.box(ivory, [0.024, 0.002, 0.001], [0, 0, 0.009]);
  const parking = pushPull(-0.18, "Parking brake", handle);
  const black = new Casting();
  black.drum(rubber, 0.022, 0.019, [0, 0, 0], "z", 36);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    black.piece(ebony, new BoxGeometry(0.002, 0.002, 0.014).rotateZ(a),
      [0.0214 * Math.cos(a), 0.0214 * Math.sin(a), 0]);
  }
  black.drum(ebony, 0.020, 0.003, [0, 0, 0.01], "z", 36);
  black.piece(satinBlack, new TorusGeometry(0.019, 0.001, 6, 36), [0, 0, 0.011]);
  black.drum(steel, 0.004, 0.001, [0, 0, 0.012]);
  const throttle = pushPull(-0.08, "Throttle", black);
  const mixtureKnob = new Casting();
  mixtureKnob.piece(red, scalloped(0.022, 7, 0.023), [0, 0, 0]);
  mixtureKnob.drum(0x9c231c, 0.011, 0.002, [0, 0, 0.012]);
  mixtureKnob.drum(chrome, 0.006, 0.002, [0, 0, 0.013]);
  const mixture = pushPull(0.005, "Mixture", mixtureKnob);

  fixed.box(rubber, [0.012, 0.054, 0.027], [0.105, 0.97, -0.538], 0.003);
  const lever = new Casting();
  lever.drum(steel, 0.003, 0.051, [0, 0, -0.024]);
  lever.box(ivory, [0.044, 0.009, 0.02], [0, 0, 0], 0.003);
  const flap = lever.join(group, finish, "Flap selector", [0.105, 0.99, -0.49]);

  const trimPlate = new Casting();
  trimPlate.drum(ebony, 0.059, 0.020, [0, 0, 0], "x", 48);
  trimPlate.drum(steel, 0.011, 0.024, [0, 0, 0], "x");
  for (let i = 0; i < 48; i++) {
    const angle = i * Math.PI / 24;
    trimPlate.piece(i % 12 === 0 ? ivory : rubber, new BoxGeometry(0.020, 0.003, 0.002).rotateX(-angle),
      [0, 0.059 * Math.sin(angle), 0.059 * Math.cos(angle)]);
  }
  const trim = trimPlate.join(group, finish, "Trim wheel", [0.035, 0.82, -0.23]);
  fixed.box(ebony, [0.024, 0.158, 0.115], [0.001, 0.78, -0.229], 0.009);
  fixed.drum(steel, 0.009, 0.05, [0.024, 0.82, -0.23], "x");
  fixed.box(rubber, [0.01, 0.08, 0.004], [0.001, 0.802, -0.17], 0.001);
  const indicator = new Casting();
  indicator.box(ivory, [0.022, 0.004, 0.004], [-0.004, 0, 0]);
  indicator.box(ivory, [0.003, 0.004, 0.048], [-0.014, 0, -0.023]);
  const trimIndex = indicator.join(group, finish, "Trim position", [0.001, 0.802, -0.167]);
  const valve = new Casting();
  fixed.drum(satinBlack, 0.032, 0.012, [0.08, 0.706, -0.2], "y");
  valve.drum(steel, 0.009, 0.016, [0, 0, 0], "y");
  valve.box(red, [0.012, 0.011, 0.028], [0, 0.004, -0.014], 0.002);
  const fuel = valve.join(group, finish, "Fuel selector", [0.08, 0.72, -0.20]);
  const mounts = fixed.join(group, finish, "Control mounts");

  // Only the exact solid hit is eligible. In particular the thumb switch
  // is a child of the wheel, but moving either one must not claim the other.
  const targets: Record<Exclude<Hardware, "fixed">, typeof wheel> = {
    yoke: wheel, transmit: ptt, leftPedal: pedals[0], rightPedal: pedals[1],
    battery: rockers[0].mesh, alternator: rockers[1].mesh, avionics: rockers[2].mesh,
    ignition: key, parkingBrake: parking, throttle, mixture, flapsDeg: flap, trim, fuelValve: fuel,
  };
  for (const [id, mesh] of Object.entries(targets)) mesh.userData.control = id;
  for (const mesh of [mounts, shaft, trimIndex]) mesh.userData.control = "fixed";

  function update(c: PhysicalControls) {
    const forward = 0.33 - 0.06 * c.pitch;
    wheel.position.z = -forward;
    wheel.rotation.z = -Math.PI / 2 * c.roll;
    shaft.scale.z = 0.556 - forward;
    shaft.position.z = -(forward + 0.556) / 2;
    ptt.position.z = c.ptt ? 0.016 : 0.018;
    pedals.forEach((pedal, i) => {
      pedal.position.z = -0.55 + (i ? -1 : 1) * c.rudder * 0.05;
      pedal.rotation.x = -MathUtils.degToRad(15 * c.brake);
    });
    for (const { id, mesh } of rockers) mesh.rotation.x = MathUtils.degToRad(c[id] ? -12 : 12);
    key.rotation.z = c.ignition === "off" ? Math.PI / 4 : c.ignition === "run" ? 0 : -Math.PI / 4;
    parking.position.z = c.parkingBrake ? -0.485 : -0.515;
    throttle.position.z = -(0.445 + 0.08 * c.throttle);
    mixture.position.z = c.mixture === "run" ? -0.525 : -0.445;
    flap.position.y = 0.99 - c.flapsDeg * 0.002;
    trim.rotation.x = 2 * Math.PI * c.trim;
    trimIndex.position.y = 0.802 - c.trim * 0.036;
    fuel.rotation.y = c.fuelValve ? -Math.PI / 2 : 0;
  }
  return { group, update, dispose() { freeGeometry(group); finish.dispose(); } };
}
