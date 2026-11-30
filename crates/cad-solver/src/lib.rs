//! confid.cad — Native 2D Geometric Constraint Solver, `fx` Expression Engine,
//! and Parametric Feature DAG Evaluator.

pub mod constraint_solver;
pub mod expr_engine;
pub mod feature_dag;

pub use constraint_solver::{
    Constraint2D, ConstraintKind, SketchEntity2D, SketchSolveResult, SketchStatus, solve_sketch_2d,
};
pub use expr_engine::{EvalError, ParameterEntry, UnitKind, evaluate_expression, resolve_parameter_table};
pub use feature_dag::{FeatureNode, FeatureOperation, ParametricDag, TimelineState};
