import type { ComponentPropsWithRef, CSSProperties } from "react";
import styles from "./scroll-view.module.css";

export type ScrollViewStyle = CSSProperties & {
  "--scroll-fade"?: string;
  "--scroll-fade-x"?: string;
  "--scroll-fade-y"?: string;
};

type ScrollViewProps = Omit<ComponentPropsWithRef<"div">, "style"> & {
  axis?: "x" | "y" | "both";
  style?: ScrollViewStyle;
};

/**
 * A native scrollable div. Edge padding keeps the first and last content outside
 * the mask at rest; negative margins preserve its alignment with nearby content.
 * Set max-height/width as usual and label focusable scroll regions at the call site.
 * Override the fade variables (including to 0px at breakpoints) in the caller's CSS.
 * Wide tracks should size their own box to their content so native end padding
 * follows the final item, rather than an overflowing grandchild.
 * No scroll listeners, measurements, extra content wrappers, or client boundary.
 */
export function ScrollView({ axis = "both", className = "", ...props }: ScrollViewProps) {
  return <div {...props} data-scroll-axis={axis} className={`${styles.viewport} ${className}`} />;
}
