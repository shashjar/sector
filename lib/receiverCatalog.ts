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
  KSQL: [
    ["Tower", "ksql_twr", [119.000]],
  ],
  KSFO: [
    ["Tower", "ksfo_twr", [120.500, 128.650], { down: true }],
    ["Ground", "ksfo_gnd", [121.800]],
  ],
  KHWD: [
    ["Tower, Ground", "khwd", [118.900, 120.200, 121.400], { down: true }],
  ],
  KNUQ: [
    ["Tower, Ground", "knuq", [124.300, 121.850, 119.550, 130.050]],
  ],
  KOAK: [
    ["Tower, Ground", "koak", [121.100, 121.750, 121.900, 127.200, 118.300]],
  ],
  KMRY: [
    ["Tower, Ground, Delivery", "kmry", [135.450, 120.875, 118.400]],
  ],
  KSCK: [
    ["Tower, Ground, Approach", "ksck", [124.800, 125.100, 123.850, 121.900, 120.300, 122.950]],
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
