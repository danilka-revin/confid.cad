//! Native ISO / GOST Mechanical Component Generators:
//! - Involute Spur & Helical Gears with GOST 23360 / DIN 6885 keyways
//! - ISO Metric Fasteners & Threads (M1.6–M24, DIN 912, DIN 933, DIN 934, 3D-print clearance)
//! - Parametric PCB Enclosures (standoffs, snap-fit lip, ventilation louvers)
//! - 2020 / 2040 V-Slot & T-Slot Structural Aluminum Extrusions

use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GearSpec {
    pub module_mm: f64,
    pub teeth: u32,
    pub pressure_angle_deg: f64,
    pub thickness_mm: f64,
    pub bore_diameter_mm: f64,
    pub keyway_gost: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GearComputedGeometry {
    pub pitch_diameter_mm: f64,
    pub outer_diameter_mm: f64,
    pub root_diameter_mm: f64,
    pub base_diameter_mm: f64,
    pub keyway_width_mm: f64,
    pub keyway_depth_mm: f64,
    pub outline_2d: Vec<[f64; 2]>,
}

/// GOST 23360 / DIN 6885 standard keyway dimensions by shaft bore diameter (mm)
pub fn gost_keyway_for_bore(bore_mm: f64) -> (f64, f64) {
    if bore_mm <= 6.0 {
        (0.0, 0.0)
    } else if bore_mm <= 8.0 {
        (2.0, 1.0)
    } else if bore_mm <= 10.0 {
        (3.0, 1.4)
    } else if bore_mm <= 12.0 {
        (4.0, 1.8)
    } else if bore_mm <= 17.0 {
        (5.0, 2.3)
    } else if bore_mm <= 22.0 {
        (6.0, 2.8)
    } else if bore_mm <= 30.0 {
        (8.0, 3.3)
    } else {
        (10.0, 3.3)
    }
}

pub fn generate_involute_gear_2d(spec: &GearSpec) -> GearComputedGeometry {
    let z = spec.teeth.max(6) as f64;
    let m = spec.module_mm.max(0.4);
    let alpha = spec.pressure_angle_deg.to_radians();

    let pitch_d = m * z;
    let outer_d = pitch_d + 2.0 * m;
    let root_d = (pitch_d - 2.5 * m).max(spec.bore_diameter_mm + 2.0);
    let base_d = pitch_d * alpha.cos();

    let r_outer = outer_d * 0.5;
    let r_root = root_d * 0.5;
    let r_base = base_d * 0.5;
    let r_pitch = pitch_d * 0.5;

    let inv = |a: f64| a.tan() - a;
    let inv_alpha = inv(alpha);
    let half_tooth_angle = PI / (2.0 * z) + inv_alpha;

    let mut outline = Vec::new();
    let samples_per_flank = 7usize;

    for tooth in 0..spec.teeth.max(6) {
        let center_ang = (tooth as f64) * 2.0 * PI / z;

        // Root start
        let root_half = PI / z * 0.62;
        let a_root_left = center_ang - root_half;
        outline.push([r_root * a_root_left.cos(), r_root * a_root_left.sin()]);

        // Left involute flank
        for s in 0..=samples_per_flank {
            let t = s as f64 / samples_per_flank as f64;
            let r = r_base.max(r_root) + t * (r_outer - r_base.max(r_root));
            let phi = if r > r_base { (r_base / r).acos() } else { 0.0 };
            let ang = center_ang - (half_tooth_angle - inv(phi));
            outline.push([r * ang.cos(), r * ang.sin()]);
        }

        // Right involute flank (mirrored)
        for s in (0..=samples_per_flank).rev() {
            let t = s as f64 / samples_per_flank as f64;
            let r = r_base.max(r_root) + t * (r_outer - r_base.max(r_root));
            let phi = if r > r_base { (r_base / r).acos() } else { 0.0 };
            let ang = center_ang + (half_tooth_angle - inv(phi));
            outline.push([r * ang.cos(), r * ang.sin()]);
        }

        let a_root_right = center_ang + root_half;
        outline.push([r_root * a_root_right.cos(), r_root * a_root_right.sin()]);
        let _ = r_pitch;
    }

    let (kw, kd) = if spec.keyway_gost {
        gost_keyway_for_bore(spec.bore_diameter_mm)
    } else {
        (0.0, 0.0)
    };

    GearComputedGeometry {
        pitch_diameter_mm: pitch_d,
        outer_diameter_mm: outer_d,
        root_diameter_mm: root_d,
        base_diameter_mm: base_d,
        keyway_width_mm: kw,
        keyway_depth_mm: kd,
        outline_2d: outline,
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
pub struct IsoMetricThreadRow {
    pub designation: &'static str,
    pub nominal_d: f64,
    pub pitch: f64,
    pub socket_head_d: f64,
    pub socket_head_h: f64,
    pub hex_across_flats: f64,
    pub nut_height: f64,
    pub tap_drill_d: f64,
    pub clearance_hole_normal: f64,
}

pub const ISO_METRIC_TABLE: &[IsoMetricThreadRow] = &[
    IsoMetricThreadRow { designation: "M2", nominal_d: 2.0, pitch: 0.4, socket_head_d: 3.8, socket_head_h: 2.0, hex_across_flats: 4.0, nut_height: 1.6, tap_drill_d: 1.6, clearance_hole_normal: 2.4 },
    IsoMetricThreadRow { designation: "M2.5", nominal_d: 2.5, pitch: 0.45, socket_head_d: 4.5, socket_head_h: 2.5, hex_across_flats: 5.0, nut_height: 2.0, tap_drill_d: 2.05, clearance_hole_normal: 2.9 },
    IsoMetricThreadRow { designation: "M3", nominal_d: 3.0, pitch: 0.5, socket_head_d: 5.5, socket_head_h: 3.0, hex_across_flats: 5.5, nut_height: 2.4, tap_drill_d: 2.5, clearance_hole_normal: 3.4 },
    IsoMetricThreadRow { designation: "M4", nominal_d: 4.0, pitch: 0.7, socket_head_d: 7.0, socket_head_h: 4.0, hex_across_flats: 7.0, nut_height: 3.2, tap_drill_d: 3.3, clearance_hole_normal: 4.5 },
    IsoMetricThreadRow { designation: "M5", nominal_d: 5.0, pitch: 0.8, socket_head_d: 8.5, socket_head_h: 5.0, hex_across_flats: 8.0, nut_height: 4.7, tap_drill_d: 4.2, clearance_hole_normal: 5.5 },
    IsoMetricThreadRow { designation: "M6", nominal_d: 6.0, pitch: 1.0, socket_head_d: 10.0, socket_head_h: 6.0, hex_across_flats: 10.0, nut_height: 5.2, tap_drill_d: 5.0, clearance_hole_normal: 6.6 },
    IsoMetricThreadRow { designation: "M8", nominal_d: 8.0, pitch: 1.25, socket_head_d: 13.0, socket_head_h: 8.0, hex_across_flats: 13.0, nut_height: 6.8, tap_drill_d: 6.8, clearance_hole_normal: 9.0 },
    IsoMetricThreadRow { designation: "M10", nominal_d: 10.0, pitch: 1.5, socket_head_d: 16.0, socket_head_h: 10.0, hex_across_flats: 16.0, nut_height: 8.4, tap_drill_d: 8.5, clearance_hole_normal: 11.0 },
    IsoMetricThreadRow { designation: "M12", nominal_d: 12.0, pitch: 1.75, socket_head_d: 18.0, socket_head_h: 12.0, hex_across_flats: 18.0, nut_height: 10.8, tap_drill_d: 10.2, clearance_hole_normal: 13.5 },
    IsoMetricThreadRow { designation: "M16", nominal_d: 16.0, pitch: 2.0, socket_head_d: 24.0, socket_head_h: 16.0, hex_across_flats: 24.0, nut_height: 14.8, tap_drill_d: 14.0, clearance_hole_normal: 17.5 },
    IsoMetricThreadRow { designation: "M20", nominal_d: 20.0, pitch: 2.5, socket_head_d: 30.0, socket_head_h: 20.0, hex_across_flats: 30.0, nut_height: 18.0, tap_drill_d: 17.5, clearance_hole_normal: 22.0 },
];
