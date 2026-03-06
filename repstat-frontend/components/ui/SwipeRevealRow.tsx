"use client";

import { useEffect, useMemo, useRef, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { animate, motion, useMotionValue, useTransform, type PanInfo } from "framer-motion";

type RowId = string | number;

interface SwipeRevealRowProps<T extends RowId> {
  rowId: T;
  openRowId: T | null;
  setOpenRowId: Dispatch<SetStateAction<T | null>>;
  onDelete: () => void;
  onEdit?: () => void;
  editVariant?: "edit" | "swap";
  deleteLabel?: string;
  editLabel?: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function SwipeRevealRow<T extends RowId>({
  rowId,
  openRowId,
  setOpenRowId,
  onDelete,
  onEdit,
  editVariant = "edit",
  deleteLabel = "Törlés",
  editLabel = "Szerkesztés",
  disabled = false,
  className = "",
  children,
}: SwipeRevealRowProps<T>) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(0);
  const actionCount = onEdit ? 2 : 1;
  const actionButtonWidth = 56;
  const actionWidth = useMemo(
    () => actionCount * actionButtonWidth,
    [actionButtonWidth, actionCount]
  );
  const isOpen = openRowId === rowId;
  const actionOpacity = useTransform(
    x,
    [0, -(actionWidth * 0.2), -actionWidth],
    [0, 0.5, 1]
  );

  useEffect(() => {
    const controls = animate(x, isOpen ? -actionWidth : 0, {
      type: "spring",
      stiffness: 500,
      damping: 40,
      mass: 0.7,
    });
    return () => controls.stop();
  }, [actionWidth, isOpen, x]);

  useEffect(() => {
    if (!isOpen) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpenRowId(null);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenRowId(null);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onEscape);
    };
  }, [isOpen, setOpenRowId]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (disabled) return;
    const shouldOpen = info.offset.x < -(actionWidth * 0.33) || info.velocity.x < -450;
    setOpenRowId(shouldOpen ? rowId : null);
  };

  return (
    <div ref={rootRef} className={`relative overflow-hidden touch-pan-y ${className}`}>
      <div
        className="absolute inset-y-0 right-0 flex items-stretch"
        style={{ width: actionWidth }}
        aria-hidden={!isOpen}
      >
        <motion.div
          className="flex items-stretch w-full"
          style={{ opacity: actionOpacity }}
          transition={{ duration: 0.12 }}
        >
          {onEdit ? (
            <button
              type="button"
              onClick={() => {
                setOpenRowId(null);
                onEdit();
              }}
              className="inline-flex items-center justify-center text-[var(--foreground)] bg-[color:color-mix(in_oklab,var(--surface)_88%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--surface)_82%,transparent)] transition-colors"
              style={{ width: actionButtonWidth }}
              aria-label={editLabel}
              title={editLabel}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-5 h-5">
                {editVariant === "swap" ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 7.5h10.75m0 0-2.75-2.75m2.75 2.75-2.75 2.75M16.5 16.5H5.75m0 0 2.75 2.75m-2.75-2.75 2.75-2.75" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Z" />
                )}
              </svg>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setOpenRowId(null);
              onDelete();
            }}
            className="inline-flex items-center justify-center text-white bg-red-600/85 hover:bg-red-600 transition-colors"
            style={{ width: actionButtonWidth }}
            aria-label={deleteLabel}
            title={deleteLabel}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673A2.25 2.25 0 0 1 15.916 21.75H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
            </svg>
          </button>
        </motion.div>
      </div>

      <motion.div
        style={{ x }}
        drag={disabled ? false : "x"}
        dragDirectionLock
        dragElastic={0.06}
        dragMomentum={false}
        dragConstraints={{ left: -actionWidth, right: 0 }}
        onDragStart={() => {
          if (openRowId !== null && openRowId !== rowId) {
            setOpenRowId(null);
          }
        }}
        onDragEnd={handleDragEnd}
        onClickCapture={(event) => {
          if (!isOpen) return;
          setOpenRowId(null);
          event.preventDefault();
          event.stopPropagation();
        }}
        className="relative z-10"
      >
        {children}
      </motion.div>
    </div>
  );
}
