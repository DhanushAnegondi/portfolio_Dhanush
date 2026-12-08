"use client";

import { motion } from "motion/react";

// Scroll reveals with motion (https://motion.dev/docs/react-scroll-animations): whileInView,
// once. Reveal is one block; RevealGroup and RevealItem stagger a list's children. The
// MotionConfig in Providers.js sets reducedMotion="user", so under prefers-reduced-motion the
// rise is dropped and only the fade remains. The `reveal` class lets the noscript rule in
// app/page.js show everything when scripting is off.
const EASE = [0.16, 1, 0.3, 1];
const VIEW = { once: true, amount: 0.15 };

export function Reveal({ children, className = "", delay = 0 }) {
  return (
    <motion.div
      className={`reveal ${className}`}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEW}
      transition={{ duration: 0.5, ease: EASE, delay }}
    >
      {children}
    </motion.div>
  );
}

const GROUP = { hidden: {}, shown: { transition: { staggerChildren: 0.09 } } };
const ITEM = {
  hidden: { opacity: 0, y: 24 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};

export function RevealGroup({ children, className = "", ...rest }) {
  return (
    <motion.ul className={`reveal ${className}`} variants={GROUP} initial="hidden" whileInView="shown" viewport={VIEW} {...rest}>
      {children}
    </motion.ul>
  );
}

export function RevealItem({ children, className = "", ...rest }) {
  return (
    <motion.li className={`reveal ${className}`} variants={ITEM} {...rest}>
      {children}
    </motion.li>
  );
}
