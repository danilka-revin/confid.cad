#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use cad_generators::{GearComputedGeometry, GearSpec, generate_involute_gear_2d};
use cad_kernel_cpp::{MassAndPrintReport, analyze_solid_mesh};
use cad_solver::{
    Constraint2D, ParameterEntry, SketchEntity2D, SketchSolveResult, resolve_parameter_table,
    solve_sketch_2d,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::process::Command;

#[derive(Debug, Serialize, Deserialize)]
pub struct GitUpdateStatus {
    pub is_git_checkout: bool,
    pub current_branch: String,
    pub local_commit: String,
    pub remote_commit: String,
    pub behind_commits: u32,
    pub message: String,
}

#[tauri::command]
fn native_resolve_parameters(
    mut entries: Vec<ParameterEntry>,
) -> Result<(Vec<ParameterEntry>, HashMap<String, f64>), String> {
    let map = resolve_parameter_table(&mut entries).map_err(|e| e.to_string())?;
    Ok((entries, map))
}

#[tauri::command]
fn native_solve_sketch(
    entities: Vec<SketchEntity2D>,
    constraints: Vec<Constraint2D>,
) -> SketchSolveResult {
    solve_sketch_2d(entities, &constraints, 80)
}

#[tauri::command]
fn native_generate_gear_profile(spec: GearSpec) -> GearComputedGeometry {
    generate_involute_gear_2d(&spec)
}

#[tauri::command]
fn native_analyze_mesh(
    positions: Vec<f32>,
    indices: Vec<u32>,
    density_g_cm3: f64,
    overhang_threshold_deg: f64,
) -> MassAndPrintReport {
    analyze_solid_mesh(&positions, &indices, density_g_cm3, overhang_threshold_deg)
}

#[tauri::command]
fn native_open_in_slicer(stl_path: String, slicer_hint: String) -> Result<String, String> {
    let candidates: Vec<&str> = match slicer_hint.to_lowercase().as_str() {
        "orca" | "orcaslicer" => vec!["orca-slicer", "OrcaSlicer"],
        "bambu" | "bambustudio" => vec!["bambu-studio", "BambuStudio"],
        "prusa" | "prusaslicer" => vec!["prusa-slicer", "PrusaSlicer"],
        _ => vec!["orca-slicer", "bambu-studio", "prusa-slicer"],
    };

    for bin in candidates {
        if Command::new(bin).arg(&stl_path).spawn().is_ok() {
            return Ok(format!("Launched {} with {}", bin, stl_path));
        }
    }

    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", &stl_path])
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(format!("Opened {} via Windows default 3D print handler", stl_path));
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&stl_path)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(format!("Opened {} via macOS LaunchServices", stl_path));
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&stl_path)
            .spawn()
            .map_err(|e| e.to_string())?;
        return Ok(format!("Opened {} via xdg-open", stl_path));
    }
}

#[tauri::command]
fn native_check_git_update() -> GitUpdateStatus {
    let branch = Command::new("git")
        .args(["rev-parse", "--abbrev-ref", "HEAD"])
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();

    if branch.is_empty() {
        return GitUpdateStatus {
            is_git_checkout: false,
            current_branch: String::new(),
            local_commit: String::new(),
            remote_commit: String::new(),
            behind_commits: 0,
            message: "Standalone binary installation (uses GitHub Releases OTA updater)".into(),
        };
    }

    let _ = Command::new("git").args(["fetch", "origin", "main", "--quiet"]).status();

    let local = Command::new("git")
        .args(["rev-parse", "--short", "HEAD"])
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();

    let remote = Command::new("git")
        .args(["rev-parse", "--short", "origin/main"])
        .output()
        .ok()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();

    let behind = Command::new("git")
        .args(["rev-list", "--count", "HEAD..origin/main"])
        .output()
        .ok()
        .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<u32>().ok())
        .unwrap_or(0);

    GitUpdateStatus {
        is_git_checkout: true,
        current_branch: branch,
        local_commit: local,
        remote_commit: remote,
        behind_commits: behind,
        message: if behind > 0 {
            format!("{} new commit(s) available on origin/main", behind)
        } else {
            "Up to date with GitHub origin/main".into()
        },
    }
}

#[tauri::command]
fn native_apply_git_update() -> Result<String, String> {
    let pull = Command::new("git")
        .args(["pull", "--ff-only", "origin", "main"])
        .output()
        .map_err(|e| e.to_string())?;

    if !pull.status.success() {
        return Err(String::from_utf8_lossy(&pull.stderr).to_string());
    }
    Ok(String::from_utf8_lossy(&pull.stdout).trim().to_string())
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            native_resolve_parameters,
            native_solve_sketch,
            native_generate_gear_profile,
            native_analyze_mesh,
            native_open_in_slicer,
            native_check_git_update,
            native_apply_git_update,
        ])
        .run(tauri::generate_context!())
        .expect("error while running confid.cad desktop application");
}
