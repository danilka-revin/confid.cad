//! Parametric Feature DAG & Timeline State (Fusion 360 Rollback Bar + Plasticity Direct Mode).

use crate::expr_engine::{ParameterEntry, resolve_parameter_table};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
pub enum FeatureOperation {
    Box {
        width: String,
        depth: String,
        height: String,
        centered: bool,
    },
    Cylinder {
        diameter: String,
        height: String,
    },
    Sphere {
        diameter: String,
    },
    Torus {
        major_radius: String,
        minor_radius: String,
    },
    Sketch2D {
        plane: String,
        sketch_id: String,
    },
    Extrude {
        target_sketch: String,
        distance: String,
        symmetric: bool,
        draft_deg: String,
        mode: String, // "new" | "join" | "cut" | "intersect"
    },
    Revolve {
        target_sketch: String,
        angle_deg: String,
        axis: String,
    },
    Fillet {
        target_body: String,
        edge_ids: Vec<u32>,
        radius: String,
    },
    Chamfer {
        target_body: String,
        edge_ids: Vec<u32>,
        distance: String,
    },
    Shell {
        target_body: String,
        face_ids: Vec<u32>,
        thickness: String,
    },
    Boolean {
        mode: String, // "union" | "cut" | "intersect"
        target_body: String,
        tool_body: String,
        keep_tools: bool,
    },
    LinearPattern {
        target_body: String,
        count_x: u32,
        spacing_x: String,
        count_y: u32,
        spacing_y: String,
    },
    CircularPattern {
        target_body: String,
        count: u32,
        angle_deg: String,
        axis: String,
    },
    Mirror {
        target_body: String,
        plane: String,
    },
    GeneratorGear {
        module_mm: String,
        teeth: u32,
        pressure_angle_deg: String,
        thickness: String,
        bore_diameter: String,
    },
    GeneratorFastener {
        standard: String, // "DIN912" | "DIN933" | "DIN934"
        thread_size: String,
        length: String,
    },
    GeneratorPcbEnclosure {
        pcb_width: String,
        pcb_length: String,
        inner_height: String,
        wall: String,
        standoff_height: String,
        vent_slots: bool,
    },
    GeneratorProfile2020 {
        series: String, // "2020" | "2040"
        length: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeatureNode {
    pub id: String,
    pub name: String,
    pub suppressed: bool,
    pub operation: FeatureOperation,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TimelineState {
    pub direct_mode: bool,
    pub rollback_index: usize,
    pub parameters: Vec<ParameterEntry>,
    pub features: Vec<FeatureNode>,
}

pub struct ParametricDag {
    pub state: TimelineState,
}

impl ParametricDag {
    pub fn new(state: TimelineState) -> Self {
        Self { state }
    }

    pub fn active_features_and_vars(
        &mut self,
    ) -> Result<(Vec<FeatureNode>, HashMap<String, f64>), String> {
        let vars = resolve_parameter_table(&mut self.state.parameters)
            .map_err(|e| e.to_string())?;
        let end = self.state.rollback_index.min(self.state.features.len());
        let active = self.state.features[..end]
            .iter()
            .filter(|f| !f.suppressed)
            .cloned()
            .collect();
        Ok((active, vars))
    }
}
