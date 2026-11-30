//! Safe Rust FFI wrapper over the compiled C++20 B-Rep & Metrology bridge (`brep_bridge.cpp`).

use serde::{Deserialize, Serialize};

#[repr(C)]
#[derive(Debug, Clone, Copy, Default)]
pub struct ConfidMassPropertiesRaw {
    pub volume_mm3: f64,
    pub surface_area_mm2: f64,
    pub center_of_gravity: [f64; 3],
    pub overhang_triangle_count: u32,
    pub non_manifold_edges: u32,
}

unsafe extern "C" {
    fn confid_cpp_analyze_mesh(
        positions: *const f32,
        vertex_count: usize,
        indices: *const u32,
        index_count: usize,
        overhang_threshold_deg: f64,
    ) -> ConfidMassPropertiesRaw;

    fn confid_cpp_has_system_occt() -> u32;
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MassAndPrintReport {
    pub volume_cm3: f64,
    pub surface_area_cm2: f64,
    pub mass_grams: f64,
    pub center_of_gravity_mm: [f64; 3],
    pub overhang_triangles: u32,
    pub watertight_manifold: bool,
    pub non_manifold_edges: u32,
    pub native_occt_linked: bool,
}

pub fn analyze_solid_mesh(
    positions: &[f32],
    indices: &[u32],
    density_g_cm3: f64,
    overhang_threshold_deg: f64,
) -> MassAndPrintReport {
    let vertex_count = positions.len() / 3;
    let raw = unsafe {
        confid_cpp_analyze_mesh(
            positions.as_ptr(),
            vertex_count,
            indices.as_ptr(),
            indices.len(),
            overhang_threshold_deg,
        )
    };
    let occt = unsafe { confid_cpp_has_system_occt() != 0 };
    let volume_cm3 = raw.volume_mm3 / 1000.0;
    let surface_area_cm2 = raw.surface_area_mm2 / 100.0;
    MassAndPrintReport {
        volume_cm3,
        surface_area_cm2,
        mass_grams: volume_cm3 * density_g_cm3,
        center_of_gravity_mm: raw.center_of_gravity,
        overhang_triangles: raw.overhang_triangle_count,
        watertight_manifold: raw.non_manifold_edges == 0 && !indices.is_empty(),
        non_manifold_edges: raw.non_manifold_edges,
        native_occt_linked: occt,
    }
}
