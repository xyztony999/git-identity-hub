import { Chip, useTheme } from "@mui/material";
import React from "react";
import { sourceLabel } from "./labels";

/** Brand chips for platform sources; verify/other/untrusted stay neutral. */
export function SourceChip(props: { source: string; size?: "small" | "medium" }) {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const brand = brandStyle(props.source, dark);
  if (!brand) {
    const emphasize = props.source === "verify" || props.source === "untrusted";
    return (
      <Chip
        size={props.size ?? "small"}
        label={sourceLabel(props.source)}
        color={emphasize ? "primary" : "default"}
        variant="outlined"
      />
    );
  }
  return (
    <Chip
      size={props.size ?? "small"}
      label={sourceLabel(props.source)}
      variant="filled"
      sx={{
        bgcolor: brand.bg,
        color: brand.fg,
        border: brand.border ? `1px solid ${brand.border}` : "1px solid transparent",
        fontWeight: 600,
        "& .MuiChip-label": { px: 1 },
      }}
    />
  );
}

function brandStyle(source: string, dark: boolean): { bg: string; fg: string; border?: string } | null {
  switch (source) {
    case "github":
      // Near-black in light mode; slightly lifted + light text in dark so it stays readable.
      return dark
        ? { bg: "#2d333b", fg: "#f0f6fc", border: "#8b949e" }
        : { bg: "#24292f", fg: "#ffffff" };
    case "gitee":
      return { bg: "#C71D23", fg: "#ffffff", border: dark ? "#ff8a80" : undefined };
    case "npm":
      return { bg: "#CB3837", fg: "#ffffff", border: dark ? "#ff8a80" : undefined };
    default:
      return null;
  }
}
