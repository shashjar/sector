/**
 * Human-reviewed LiveATC listings, https://www.liveatc.net/search/?icao=kbos
 * MHz here describe monitored channels, not a substitute for FAA assignments.
 * Order by useful defaults, then sectors and mixed receivers. Backups must
 * carry the same channel set. Do not infer a stream from a published frequency.
 */
export const LISTING_DATE = "2026-12-22";
type Receiver = [
  positions: string, mount: string, mhz: number[],
  options?: { label?: string; down?: true; backups?: string[] },
];

export const catalog: Record<string, Receiver[]> = {
  // Bay Area and nearby fields
  KHAF: [
    ["CTAF", "khaf2", [122.800]],
  ],
  KCCR: [
    ["Tower", "kccr1_twr", [119.700], { backups: ["kccr1_twr_r"] }],
    ["Ground", "kccr1_gnd", [121.900]],
    ["ATIS", "kccr1_atis", [124.700]],
    ["Combined · Tower, Ground", "kccr1_gnd_twr", [119.700, 121.900], { backups: ["kccr2"] }],
  ],
  KLVK: [
    ["Tower", "klvk1_twr", [118.100, 128.200]],
    ["Ground", "klvk1_gnd", [121.600]],
    ["ATIS", "klvk1_atis", [119.650]],
    ["Tower · 118.1", "klvk1_twr_118100", [118.100]],
    ["Tower · 128.2", "klvk1_twr_128200", [128.200]],
    ["Combined · Tower, Ground", "klvk1_gnd_twr", [118.100, 128.200, 121.600]],
  ],
  KSJC: [
    ["Tower", "ksjc6_twr", [124.000], { backups: ["krhv1_ksjc_twr"] }],
    ["Ground", "ksjc6_gnd", [121.700]],
    ["Both towers", "ksjc_twr2", [120.700, 124.000]],
    ["NORCAL approach", "ksjc_app2", [120.100, 121.300]],
  ],
  KRHV: [
    ["Tower", "krhv1_twr", [119.800, 126.100]],
    ["Ground", "krhv1_gnd", [121.650]],
    ["ATIS", "krhv1_atis", [125.200]],
    ["Combined · Tower, Ground", "krhv1", [119.800, 126.100, 121.650]],
  ],
  KPAO: [
    ["Tower", "kpao2", [118.600]],
    ["Ground", "kpao2_gnd", [125.000]],
    ["ATIS", "kpao2_atis", [135.275]],
  ],
  KAPC: [
    ["Tower", "kapc1_twr", [118.700]],
    ["Ground, Delivery", "kapc1_del_gnd", [121.700, 127.850]],
  ],
  KSQL: [
    ["Tower", "ksql_twr", [119.000]],
    ["Ground", "ksql_gnd", [118.025]],
    ["Combined · Tower, Ground", "ksql2", [119.000, 118.025]],
  ],
  KSFO: [
    ["Tower, Ground, Delivery", "ksfo_twr2", [120.500, 128.650, 121.800, 124.250]],
    ["Ground", "ksfo_gnd", [121.800]],
    ["Combined · Tower, Ground", "ksfo_gnd_twr", [120.500, 121.800]],
    ["Alternate · Tower, Ground, Delivery", "ksfo_gnd2", [128.650, 118.200, 124.250]],
    ["NORCAL approach · 28L/R", "ksfo_app2", [133.950, 120.350, 133.175, 128.325, 135.650]],
    ["Departure · 120.9 / 127.0", "ksfo_dep1", [120.900, 127.000]],
    ["Departure · 135.1", "ksfo_dep2", [127.975, 135.100]],
    ["Ramp", "ksfo_ramp", [127.575, 119.225, 131.000]],
    ["Company channels", "ksfo_co", []],
    ["Dedicated tower", "ksfo_twr", [120.500, 128.650], { label: "KSFO Tower", down: true }],
    ["D-ATIS", "ksfo_atis", [118.850], { down: true }],
  ],
  KHWD: [
    ["Tower, Ground", "khwd", [118.900, 120.200, 121.400], { down: true }],
  ],
  KNUQ: [
    ["Tower, Ground", "knuq", [124.300, 121.850, 119.550, 130.050]],
  ],
  KOAK: [
    ["Tower, Ground, Delivery", "koak", [121.100, 121.750, 121.900, 127.200, 118.300]],
    ["NORCAL approach", "koak_app", [125.350, 124.400]],
    ["NORCAL departure", "koak_dep", [120.900, 127.000, 127.975, 135.100]],
  ],
  KMRY: [
    ["Tower, Ground, Delivery", "kmry", [135.450, 120.875, 118.400]],
    ["ATIS", "kmry_atis", [119.250]],
    ["Approach / departure", "kmry_app", [133.000, 127.150]],
  ],
  KSCK: [
    ["Tower", "ksck2_twr", [120.300]],
    ["Ground", "ksck2_gnd", [121.900]],
    ["Combined · Tower, Ground, Approach", "ksck", [124.800, 125.100, 123.850, 121.900, 120.300, 122.950]],
    ["Guard", "ksck2_guard", [121.500]],
  ],

  // Boston terminal area
  KBOS: [
    ["Tower", "kbos1_twr", [132.225, 128.800]],
    ["Ground", "kbos1_gnd_121900", [121.900]],
    ["ATIS", "kbos1_atis", [135.000]],
    ["East tower", "kbos1_twr_132225", [132.225]],
    ["West tower", "kbos1_twr_128800", [128.800]],
    ["Heli / Skyways tower", "kbos1_twr_heli", [124.725]],
    ["Clearance delivery", "kbos1_del", [121.650]],
    ["Approach · Final", "kbos1_app_fin1", [126.500]],
    ["Approach / departure · North", "kbos1_app_north", [118.250]],
    ["Approach / departure · South", "kbos1_app_south", [120.600]],
    ["Departure · Initial", "kbos1_dep_133000", [133.000]],
    ["Gate", "kbos1_gate", [134.050]],
    ["Massport gate", "kbos1_massportgate", [131.100]],
    ["Flight service", "kbos_murp_fs", [122.200]],
  ],
  KBED: [
    ["ATIS", "kbed_murp_atis2", [124.600], { backups: ["kbed1_atis"] }],
    ["Approach / departure · North", "kbed_murp_app", [124.400], { backups: ["kbed1_app"] }],
    ["Tower", "kbed1_twr", [118.500], { down: true }],
    ["Ground", "kbed1_gnd", [121.700], { down: true }],
    ["Tower, Ground", "kbed1_gnd_twr", [118.500, 121.700], { down: true }],
    ["Clearance delivery", "kbed1_del", [121.850], { down: true }],
    ["Delivery, Ground", "kbed1_del_gnd", [121.850, 121.700], { down: true }],
  ],
  KLWM: [
    ["Tower", "klwm_twr", [119.250], { backups: ["klwm2_murp_twr"] }],
    ["Ground", "klwm_gnd", [124.300]],
    ["ATIS", "klwm_atis", [126.750]],
    ["Clearance delivery · Night", "klwm_del", [126.150]],
    ["Combined · Tower, Ground, more", "klwm", [119.250, 124.300, 126.150, 122.850, 121.500, 130.600]],
  ],
  KASH: [
    ["Tower", "kash1_twr", [133.200], { backups: ["kmht_murp_kash_twr"] }],
    ["Ground", "kash1_gnd", [121.800]],
    ["ATIS", "kash1_atis", [125.100], { backups: ["kash_murp_atis2"] }],
    ["Approach / departure · MHT", "kmht_app", [125.825, 124.900, 134.750, 127.350]],
    ["Combined · Tower, Ground, FBO", "kash1_gnd_twr", [133.200, 121.800, 129.750]],
    ["FBO, Ground", "kash1_gnd_fbo", [129.750, 121.800]],
    ["Guard", "kash1_guard", [121.500]],
  ],

  // Other busy terminals
  KJFK: [
    ["Tower", "kjfk_twr", [119.100]],
  ],
  KLAX: [
    ["Tower", "klax_twr", [133.900, 119.800, 120.950], { down: true }],
  ],
  KATL: [
    ["Tower", "katl_twr", [119.500, 119.100, 125.325, 123.850, 119.300], { label: "KATL Tower (scanning)" }],
  ],
  KDCA: [
    ["Tower, Approach", "kdca", [121.500, 124.700, 119.100, 134.350]],
  ],
};
