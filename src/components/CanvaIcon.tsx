import React, { useId } from 'react';

interface CanvaIconProps {
  className?: string;
}

export const CanvaIcon: React.FC<CanvaIconProps> = ({ className = 'h-3.5 w-3.5' }) => {
  const gradId = useId();

  return (
    <svg
      viewBox="0 0 360 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <g>
        <path
          transform="matrix(1 0 0 1 0 0)"
          d="M360 180C360 279.411 279.411 360 180 360C80.589 360 0 279.411 0 180C0 80.589 80.589 0 180 0C279.411 0 360 80.589 360 180Z"
          fill={`url(#${gradId})`}
        />
        <path
          transform="matrix(1 0 0 1 91 62)"
          d="M165 148C167 147 169 149 169 153C169 170 148 200 123 214C105 223 85 225 65 221C21 212 0 172 0 127C0 72 33 24 78 6C98 -2 123 -2 141 6C158 14 166 28 166 44C166 60 157 74 143 82C136 86 129 84 128 79C127 75 131 68 135 59C139 50 140 39 136 30C131 18 119 14 105 16C79 19 57 42 45 74C35 100 34 134 41 159C50 189 70 204 96 203C121 202 145 182 159 156C162 151 164 149 165 148Z"
          fill="#FFFFFF"
        />
      </g>
      <defs>
        <linearGradient
          id={gradId}
          x1="50.4"
          y1="50.4"
          x2="309.6"
          y2="309.6"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#00C4CC" />
          <stop offset="0.48" stopColor="#2088EC" />
          <stop offset="1" stopColor="#7D2AE8" />
        </linearGradient>
      </defs>
    </svg>
  );
};
