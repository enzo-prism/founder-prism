import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { shortDate, type Source } from "./types";

export function VideoVersionPicker({ sources, source, onChange }: {
  sources: Source[];
  source: Source;
  onChange: (source: Source) => void;
}) {
  return (
    <Select.Root
      value={source.id}
      onValueChange={(id) => {
        const next = sources.find((item) => item.id === id);
        if (next && next.id !== source.id) onChange(next);
      }}
    >
      <Select.Trigger className="version-trigger" aria-label={`Video version, ${source.platform}`}>
        {source.platform}
        <Select.Icon><ChevronDown size={14} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="clip-menu-positioner" align="start" sideOffset={6}
          collisionPadding={10} alignItemWithTrigger={false}>
          <Select.Popup className="version-menu">
            <div className="version-label">Video version</div>
            <Select.List aria-label="Video version">
              {sources.map((item) => (
                <Select.Item key={item.id} value={item.id} className="version-option">
                  <div>
                    <Select.ItemText>{item.platform}</Select.ItemText>
                    <time dateTime={item.date}>{shortDate(item.date)}</time>
                  </div>
                  <Select.ItemIndicator><Check size={16} aria-hidden="true" /></Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
