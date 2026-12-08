"use client";

import { MotionConfig } from "motion/react";

// reducedMotion="user": motion drops transform and layout animation when the visitor asks for
// reduced motion, and keeps opacity changes.
export default function Providers({ children }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
