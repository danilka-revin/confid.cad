//! Damped Gauss-Newton / Levenberg-Marquardt 2D geometric constraint solver for Sketch Mode.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum SketchEntity2D {
    Point {
        id: String,
        x: f64,
        y: f64,
        fixed: bool,
        construction: bool,
    },
    Line {
        id: String,
        p1: String,
        p2: String,
        construction: bool,
    },
    Circle {
        id: String,
        center: String,
        radius: f64,
        construction: bool,
    },
    Arc {
        id: String,
        center: String,
        p1: String,
        p2: String,
        construction: bool,
    },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ConstraintKind {
    Coincident,
    Horizontal,
    Vertical,
    Parallel,
    Perpendicular,
    Equal,
    Concentric,
    Midpoint,
    Symmetric,
    Fix,
    Distance,
    Diameter,
    Radius,
    Angle,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Constraint2D {
    pub id: String,
    pub kind: ConstraintKind,
    pub entities: Vec<String>,
    pub value: Option<f64>,
    pub expression: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SketchStatus {
    UnderConstrained,
    FullyConstrained,
    OverConstrained,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SketchSolveResult {
    pub entities: Vec<SketchEntity2D>,
    pub residual: f64,
    pub iterations: usize,
    pub degrees_of_freedom: isize,
    pub status: SketchStatus,
}

pub fn solve_sketch_2d(
    mut entities: Vec<SketchEntity2D>,
    constraints: &[Constraint2D],
    max_iters: usize,
) -> SketchSolveResult {
    let mut point_indices: HashMap<String, usize> = HashMap::new();
    let mut vars: Vec<f64> = Vec::new();
    let mut fixed_mask: Vec<bool> = Vec::new();

    for ent in &entities {
        if let SketchEntity2D::Point { id, x, y, fixed, .. } = ent {
            let base = vars.len();
            point_indices.insert(id.clone(), base);
            vars.push(*x);
            vars.push(*y);
            fixed_mask.push(*fixed);
            fixed_mask.push(*fixed);
        }
    }

    let mut line_map: HashMap<String, (String, String)> = HashMap::new();
    let mut circle_radii: HashMap<String, usize> = HashMap::new();
    for ent in &entities {
        match ent {
            SketchEntity2D::Line { id, p1, p2, .. } => {
                line_map.insert(id.clone(), (p1.clone(), p2.clone()));
            }
            SketchEntity2D::Circle { id, radius, .. } => {
                let idx = vars.len();
                circle_radii.insert(id.clone(), idx);
                vars.push(*radius);
                fixed_mask.push(false);
            }
            _ => {}
        }
    }

    let eval_residuals = |state: &[f64]| -> Vec<f64> {
        let mut res = Vec::new();
        for c in constraints {
            match c.kind {
                ConstraintKind::Coincident if c.entities.len() >= 2 => {
                    if let (Some(&i1), Some(&i2)) = (
                        point_indices.get(&c.entities[0]),
                        point_indices.get(&c.entities[1]),
                    ) {
                        res.push(state[i1] - state[i2]);
                        res.push(state[i1 + 1] - state[i2 + 1]);
                    }
                }
                ConstraintKind::Horizontal if !c.entities.is_empty() => {
                    if let Some((p1, p2)) = line_map.get(&c.entities[0]) {
                        if let (Some(&i1), Some(&i2)) = (point_indices.get(p1), point_indices.get(p2)) {
                            res.push(state[i1 + 1] - state[i2 + 1]);
                        }
                    }
                }
                ConstraintKind::Vertical if !c.entities.is_empty() => {
                    if let Some((p1, p2)) = line_map.get(&c.entities[0]) {
                        if let (Some(&i1), Some(&i2)) = (point_indices.get(p1), point_indices.get(p2)) {
                            res.push(state[i1] - state[i2]);
                        }
                    }
                }
                ConstraintKind::Distance => {
                    let target = c.value.unwrap_or(10.0);
                    if c.entities.len() == 1 {
                        if let Some((p1, p2)) = line_map.get(&c.entities[0]) {
                            if let (Some(&i1), Some(&i2)) = (point_indices.get(p1), point_indices.get(p2)) {
                                let dx = state[i2] - state[i1];
                                let dy = state[i2 + 1] - state[i1 + 1];
                                res.push((dx * dx + dy * dy).sqrt() - target);
                            }
                        }
                    } else if c.entities.len() >= 2 {
                        if let (Some(&i1), Some(&i2)) = (
                            point_indices.get(&c.entities[0]),
                            point_indices.get(&c.entities[1]),
                        ) {
                            let dx = state[i2] - state[i1];
                            let dy = state[i2 + 1] - state[i1 + 1];
                            res.push((dx * dx + dy * dy).sqrt() - target);
                        }
                    }
                }
                ConstraintKind::Parallel if c.entities.len() >= 2 => {
                    if let (Some((a1, a2)), Some((b1, b2))) = (
                        line_map.get(&c.entities[0]),
                        line_map.get(&c.entities[1]),
                    ) {
                        if let (Some(&ia1), Some(&ia2), Some(&ib1), Some(&ib2)) = (
                            point_indices.get(a1),
                            point_indices.get(a2),
                            point_indices.get(b1),
                            point_indices.get(b2),
                        ) {
                            let ax = state[ia2] - state[ia1];
                            let ay = state[ia2 + 1] - state[ia1 + 1];
                            let bx = state[ib2] - state[ib1];
                            let by = state[ib2 + 1] - state[ib1 + 1];
                            res.push(ax * by - ay * bx);
                        }
                    }
                }
                ConstraintKind::Perpendicular if c.entities.len() >= 2 => {
                    if let (Some((a1, a2)), Some((b1, b2))) = (
                        line_map.get(&c.entities[0]),
                        line_map.get(&c.entities[1]),
                    ) {
                        if let (Some(&ia1), Some(&ia2), Some(&ib1), Some(&ib2)) = (
                            point_indices.get(a1),
                            point_indices.get(a2),
                            point_indices.get(b1),
                            point_indices.get(b2),
                        ) {
                            let ax = state[ia2] - state[ia1];
                            let ay = state[ia2 + 1] - state[ia1 + 1];
                            let bx = state[ib2] - state[ib1];
                            let by = state[ib2 + 1] - state[ib1 + 1];
                            res.push(ax * bx + ay * by);
                        }
                    }
                }
                ConstraintKind::Equal if c.entities.len() >= 2 => {
                    if let (Some((a1, a2)), Some((b1, b2))) = (
                        line_map.get(&c.entities[0]),
                        line_map.get(&c.entities[1]),
                    ) {
                        if let (Some(&ia1), Some(&ia2), Some(&ib1), Some(&ib2)) = (
                            point_indices.get(a1),
                            point_indices.get(a2),
                            point_indices.get(b1),
                            point_indices.get(b2),
                        ) {
                            let la = ((state[ia2] - state[ia1]).powi(2)
                                + (state[ia2 + 1] - state[ia1 + 1]).powi(2))
                            .sqrt();
                            let lb = ((state[ib2] - state[ib1]).powi(2)
                                + (state[ib2 + 1] - state[ib1 + 1]).powi(2))
                            .sqrt();
                            res.push(la - lb);
                        }
                    }
                }
                ConstraintKind::Radius | ConstraintKind::Diameter if !c.entities.is_empty() => {
                    if let Some(&r_idx) = circle_radii.get(&c.entities[0]) {
                        let v = c.value.unwrap_or(10.0);
                        let target_r = if c.kind == ConstraintKind::Diameter {
                            v * 0.5
                        } else {
                            v
                        };
                        res.push(state[r_idx] - target_r);
                    }
                }
                _ => {}
            }
        }
        res
    };

    let mut iter = 0;
    let eps = 1e-6;
    let damping = 0.45;
    let mut residual_norm = 0.0;

    while iter < max_iters {
        let r = eval_residuals(&vars);
        residual_norm = r.iter().map(|v| v * v).sum::<f64>().sqrt();
        if residual_norm < 1e-7 || r.is_empty() {
            break;
        }
        let n = vars.len();
        let mut grad = vec![0.0; n];
        for j in 0..n {
            if fixed_mask[j] {
                continue;
            }
            let mut perturbed = vars.clone();
            perturbed[j] += eps;
            let r_plus = eval_residuals(&perturbed);
            let mut g = 0.0;
            for (rk, rpk) in r.iter().zip(r_plus.iter()) {
                let dr = (rpk - rk) / eps;
                g += dr * rk;
            }
            grad[j] = g;
        }
        let grad_norm = grad.iter().map(|v| v * v).sum::<f64>().sqrt();
        if grad_norm < 1e-12 {
            break;
        }
        let step_scale = (damping * residual_norm / (grad_norm + 1e-9)).min(1.0);
        for j in 0..n {
            if !fixed_mask[j] {
                vars[j] -= step_scale * grad[j];
            }
        }
        iter += 1;
    }

    for ent in &mut entities {
        match ent {
            SketchEntity2D::Point { id, x, y, .. } => {
                if let Some(&idx) = point_indices.get(id) {
                    *x = vars[idx];
                    *y = vars[idx + 1];
                }
            }
            SketchEntity2D::Circle { id, radius, .. } => {
                if let Some(&idx) = circle_radii.get(id) {
                    *radius = vars[idx].max(0.01);
                }
            }
            _ => {}
        }
    }

    let free_vars = fixed_mask.iter().filter(|&&f| !f).count() as isize;
    let eq_count = eval_residuals(&vars).len() as isize;
    let dof = free_vars - eq_count;
    let status = if residual_norm > 1e-2 {
        SketchStatus::OverConstrained
    } else if dof <= 0 {
        SketchStatus::FullyConstrained
    } else {
        SketchStatus::UnderConstrained
    };

    SketchSolveResult {
        entities,
        residual: residual_norm,
        iterations: iter,
        degrees_of_freedom: dof.max(0),
        status,
    }
}
