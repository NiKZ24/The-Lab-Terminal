import React from "react";
import "./build-stamp.css";
import { buildInfo, buildLabel } from "../build-info.js";

const injected = typeof __THELAB_BUILD__ === "undefined" ? buildInfo() : __THELAB_BUILD__;
export default function BuildStamp({ info = injected }) {
  return <span className="lab-build-stamp" title="Build metadata, not live feed or release certification" aria-label={"Build: " + buildLabel(info)}>
    <span aria-hidden="true">BUILD</span> {buildLabel(info)}
  </span>;
}
