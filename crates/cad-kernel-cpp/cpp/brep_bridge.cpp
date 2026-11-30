#include "brep_bridge.hpp"
#include <cmath>
#include <unordered_map>
#include <cstdint>

namespace {
struct EdgeKey {
    uint32_t a;
    uint32_t b;
    bool operator==(const EdgeKey& o) const noexcept {
        return a == o.a && b == o.b;
    }
};

struct EdgeKeyHash {
    size_t operator()(const EdgeKey& k) const noexcept {
        return (static_cast<size_t>(k.a) << 32) ^ static_cast<size_t>(k.b);
    }
};
} // namespace

extern "C" ConfidMassProperties confid_cpp_analyze_mesh(
    const float* positions,
    size_t vertex_count,
    const uint32_t* indices,
    size_t index_count,
    double overhang_threshold_deg
) {
    ConfidMassProperties out{};
    if (!positions || !indices || vertex_count == 0 || index_count < 3) {
        return out;
    }

    double total_vol6 = 0.0;
    double total_area = 0.0;
    double cx = 0.0, cy = 0.0, cz = 0.0;

    // Overhang relative to +Z build direction: faces pointing downward with angle > threshold from vertical
    const double cos_limit = -std::cos((90.0 - overhang_threshold_deg) * 3.14159265358979323846 / 180.0);
    std::unordered_map<EdgeKey, uint32_t, EdgeKeyHash> undirected_edge_counts;
    undirected_edge_counts.reserve(index_count);

    for (size_t t = 0; t + 2 < index_count; t += 3) {
        const uint32_t i0 = indices[t];
        const uint32_t i1 = indices[t + 1];
        const uint32_t i2 = indices[t + 2];
        if (i0 >= vertex_count || i1 >= vertex_count || i2 >= vertex_count) {
            continue;
        }

        const double x0 = positions[i0 * 3 + 0], y0 = positions[i0 * 3 + 1], z0 = positions[i0 * 3 + 2];
        const double x1 = positions[i1 * 3 + 0], y1 = positions[i1 * 3 + 1], z1 = positions[i1 * 3 + 2];
        const double x2 = positions[i2 * 3 + 0], y2 = positions[i2 * 3 + 1], z2 = positions[i2 * 3 + 2];

        // Signed 6x tetrahedron volume from origin
        const double v6 = x0 * (y1 * z2 - y2 * z1)
                        - y0 * (x1 * z2 - x2 * z1)
                        + z0 * (x1 * y2 - x2 * y1);
        total_vol6 += v6;
        cx += (x0 + x1 + x2) * v6;
        cy += (y0 + y1 + y2) * v6;
        cz += (z0 + z1 + z2) * v6;

        // Triangle normal & surface area
        const double ux = x1 - x0, uy = y1 - y0, uz = z1 - z0;
        const double vx = x2 - x0, vy = y2 - y0, vz = z2 - z0;
        const double nx = uy * vz - uz * vy;
        const double ny = uz * vx - ux * vz;
        const double nz = ux * vy - uy * vx;
        const double norm_len = std::sqrt(nx * nx + ny * ny + nz * nz);
        if (norm_len > 1e-12) {
            total_area += 0.5 * norm_len;
            const double unit_nz = nz / norm_len;
            const double min_z = std::fmin(z0, std::fmin(z1, z2));
            if (min_z > 0.15 && unit_nz < cos_limit) {
                out.overhang_triangle_count += 1;
            }
        }

        const uint32_t tri[3] = { i0, i1, i2 };
        for (int e = 0; e < 3; ++e) {
            uint32_t a = tri[e];
            uint32_t b = tri[(e + 1) % 3];
            if (a > b) {
                uint32_t tmp = a;
                a = b;
                b = tmp;
            }
            undirected_edge_counts[EdgeKey{a, b}] += 1;
        }
    }

    if (std::abs(total_vol6) > 1e-12) {
        out.center_of_gravity[0] = cx / (4.0 * total_vol6);
        out.center_of_gravity[1] = cy / (4.0 * total_vol6);
        out.center_of_gravity[2] = cz / (4.0 * total_vol6);
    }
    out.volume_mm3 = std::abs(total_vol6) / 6.0;
    out.surface_area_mm2 = total_area;

    uint32_t non_manifold = 0;
    for (const auto& kv : undirected_edge_counts) {
        if (kv.second != 2) {
            non_manifold += 1;
        }
    }
    out.non_manifold_edges = non_manifold;
    return out;
}

extern "C" uint32_t confid_cpp_has_system_occt(void) {
#ifdef CONFID_HAS_SYSTEM_OCCT
    return 1u;
#else
    return 0u;
#endif
}
