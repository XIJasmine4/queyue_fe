import type { WorkType } from "@/types";

const options = [
  { value: "", label: "全部" },
  { value: "IMAGE_TEXT", label: "图文" },
  { value: "VIDEO", label: "视频" },
] as const;

type Props = {
  value: WorkType | "";
  onChange: (value: WorkType | "") => void;
  className?: string;
};

const WorkTypeFilter = ({ value, onChange, className }: Props) => (
  <div className={className} role="group" aria-label="筛选作品类型">
    {options.map(option => (
      <button key={option.value} type="button" aria-pressed={value === option.value}
        onClick={() => onChange(option.value)}>{option.label}</button>
    ))}
  </div>
);

export default WorkTypeFilter;
