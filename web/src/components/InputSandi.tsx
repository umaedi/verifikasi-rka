"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type InputHTMLAttributes } from "react";

/** Input kata sandi dengan tombol ikon mata untuk menampilkan/menyembunyikan isinya. */
export function InputSandi({ className = "", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [tampil, setTampil] = useState(false);
  const label = tampil ? "Sembunyikan kata sandi" : "Tampilkan kata sandi";
  return (
    <div className="relative">
      <input {...props} type={tampil ? "text" : "password"} className={`input pr-11 ${className}`} />
      <button
        type="button"
        onClick={() => setTampil((t) => !t)}
        aria-label={label}
        aria-pressed={tampil}
        aria-controls={props.id}
        title={label}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted hover:text-primary focus-visible:text-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        {tampil ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}
