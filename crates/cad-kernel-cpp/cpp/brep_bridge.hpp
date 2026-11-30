#pragma once
#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct ConfidMassProperties {
    double volume_mm3;
    double surface_area_mm2;
    double center_of_gravity[3];
    uint32_t overhang_triangle_count;
    uint32_t non_manifold_edges;
} ConfidMassProperties;

/// Exact divergence-theorem signed volume, surface area, CoG, and 3D print overhang analysis
/// computed natively in C++20 over indexed triangle buffers.
ConfidMassProperties confid_cpp_analyze_mesh(
    const float* positions,
    size_t vertex_count,
    const uint32_t* indices,
    size_t index_count,
    double overhang_threshold_deg
);

uint32_t confid_cpp_has_system_occt(void);

#ifdef __cplusplus
}
#endif
