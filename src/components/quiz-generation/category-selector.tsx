"use client";

import { useQuizCategories } from "@/hooks/use-quiz-categories";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CategorySelectorProps {
  value: string;
  newCategory: string;
  onValueChange: (value: string) => void;
  onNewCategoryChange: (value: string) => void;
  label?: string;
}

export function CategorySelector({
  value,
  newCategory,
  onValueChange,
  onNewCategoryChange,
  label = "カテゴリ",
}: CategorySelectorProps) {
  const categories = useQuizCategories();
  const isCreatingNew = value === "__new__";

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Select
        value={value}
        onValueChange={onValueChange}
      >
        <SelectTrigger>
          <SelectValue placeholder="カテゴリを選択" />
        </SelectTrigger>
        <SelectContent>
          {categories.map((cat) => (
            <SelectItem key={cat} value={cat}>
              {cat}
            </SelectItem>
          ))}
          <SelectItem value="__new__">新規カテゴリを作成</SelectItem>
        </SelectContent>
      </Select>
      {isCreatingNew && (
        <div className="mt-2">
          <Label>新規カテゴリ名</Label>
          <Input
            value={newCategory}
            onChange={(e) => onNewCategoryChange(e.target.value)}
            placeholder="新しいカテゴリ名を入力"
          />
        </div>
      )}
    </div>
  );
}
