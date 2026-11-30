use std::env;

fn main() {
    println!("cargo:rerun-if-changed=cpp/brep_bridge.hpp");
    println!("cargo:rerun-if-changed=cpp/brep_bridge.cpp");

    let mut build = cc::Build::new();
    build
        .cpp(true)
        .std("c++20")
        .file("cpp/brep_bridge.cpp")
        .warnings(false);

    // Optional native OpenCascade linkage when OCCT headers/libs are installed on the machine
    if let Ok(occt_inc) = env::var("OCCT_INCLUDE_DIR") {
        build.include(occt_inc);
        build.define("CONFID_HAS_SYSTEM_OCCT", Some("1"));
    }
    if let Ok(occt_lib) = env::var("OCCT_LIB_DIR") {
        println!("cargo:rustc-link-search=native={}", occt_lib);
        for lib in [
            "TKernel",
            "TKMath",
            "TKBRep",
            "TKTopAlgo",
            "TKPrim",
            "TKBO",
            "TKFillet",
            "TKOffset",
            "TKHLR",
            "TKMesh",
            "TKSTEP",
            "TKSTL",
        ] {
            println!("cargo:rustc-link-lib=dylib={}", lib);
        }
    }

    build.compile("confid_brep_cpp");
}
