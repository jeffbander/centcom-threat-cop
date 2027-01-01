export type PaletteCommand = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string[];
};

export const OPS_SHORTCUTS = {
  palette: "Ctrl+K",
  mute: "M",
  launchWatch: "W",
  standDown: "S",
  search: "/",
} as const;

export function filterPaletteCommands(
  commands: PaletteCommand[],
  query: string,
): PaletteCommand[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return commands;
  return commands.filter((command) => {
    const hay = [
      command.label,
      command.group,
      command.hint ?? "",
      ...(command.keywords ?? []),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(needle);
  });
}
