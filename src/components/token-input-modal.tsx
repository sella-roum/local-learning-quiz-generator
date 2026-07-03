"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ShieldAlert } from "lucide-react";
import { APP_ACCESS_TOKEN_STORAGE_KEY } from "@/lib/app-access-token-storage";

interface TokenInputModalProps {
  open: boolean;
  onClose: () => void;
}

export function TokenInputModal({ open, onClose }: TokenInputModalProps) {
  const [token, setToken] = useState("");

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      onClose();
    } else {
      // Read the stored token when the modal opens
      const stored = localStorage.getItem(APP_ACCESS_TOKEN_STORAGE_KEY) ?? "";
      setToken(stored);
    }
  };

  const handleSave = () => {
    const trimmed = token.trim();
    if (trimmed) {
      localStorage.setItem(APP_ACCESS_TOKEN_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(APP_ACCESS_TOKEN_STORAGE_KEY);
    }
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-500" />
            APP_ACCESS_TOKEN の入力
          </DialogTitle>
          <DialogDescription>
            サーバーが認証トークンを要求しています。管理者から提供された
            APP_ACCESS_TOKEN を入力してください。
            <br />
            トークンはこのブラウザに保存され、次回以降のAPIリクエストに自動付与されます。
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="token-input">APP_ACCESS_TOKEN</Label>
          <Input
            id="token-input"
            type="password"
            placeholder="トークンを入力"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            autoFocus
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            キャンセル
          </Button>
          <Button onClick={handleSave} disabled={!token.trim()}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
