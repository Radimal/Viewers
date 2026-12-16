import React from 'react';

/**
 * Radimal icons, registered via addIcon in the default extension's init
 * (3.13's supported mechanism — Icons.ByName resolves registered names, so
 * no ui-next patch is needed). SVGs ported from the fork's Icons.tsx.
 */

type IconProps = React.SVGProps<SVGSVGElement>;

export const ToolMonitor = (props: IconProps) => (
  <svg
    width="24px"
    height="24px"
    viewBox="0 0 24 24"
    {...props}
  >
    <g
      id="ToolMonitor"
      stroke="none"
      strokeWidth="1"
      fill="none"
      fillRule="evenodd"
    >
      <rect
        x="0"
        y="0"
        width="24"
        height="24"
      ></rect>
      <path
        d="M4 4h16v12H4z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
      <path
        d="M2 20h20M12 16v4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
    </g>
  </svg>
);

export const CloseWindows = (props: IconProps) => (
  <svg
    width="24px"
    height="24px"
    viewBox="0 0 24 24"
    {...props}
  >
    <g
      id="CloseWindows"
      stroke="none"
      strokeWidth="1"
      fill="none"
      fillRule="evenodd"
    >
      <rect
        x="0"
        y="0"
        width="24"
        height="24"
      ></rect>
      <path
        d="M4 4h16v12H4z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
      <path
        d="M2 20h20M12 16v4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></path>
      <line
        x1="8"
        y1="8"
        x2="16"
        y2="16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></line>
      <line
        x1="16"
        y1="8"
        x2="8"
        y2="16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></line>
    </g>
  </svg>
);

export const OpenSavedWindows = (props: IconProps) => (
  <svg
    width="24px"
    height="24px"
    viewBox="0 0 24 24"
    {...props}
  >
    <g
      id="OpenWindows"
      stroke="none"
      strokeWidth="1"
      fill="none"
      fillRule="evenodd"
    >
      <rect
        x="0"
        y="0"
        width="24"
        height="24"
      ></rect>
      <rect
        x="4"
        y="4"
        width="12"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></rect>
      <rect
        x="8"
        y="8"
        width="12"
        height="12"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      ></rect>
    </g>
  </svg>
);

/**
 * PDF sheet with the Radimal logo. Pure presentational — visibility is the
 * caller's concern (the fork embedded hasCase/isChecked gating in the icon;
 * that now lives with the case-status cache).
 */
export const RadimalPdf = (props: IconProps) => {
  const reactId = React.useId();
  const patternId = `radimal-pdf-pattern-${reactId}`;
  const imageId = `radimal-pdf-image-${reactId}`;

  return (
    <svg
      width="16"
      height="20"
      viewBox="0 0 17 21"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
      {...props}
    >
      <path
        d="M2.5 0.5C1.4 0.5 0.5 1.4 0.5 2.5V18.5C0.5 19.6 1.4 20.5 2.5 20.5H14.5C15.6 20.5 16.5 19.6 16.5 18.5V6.5L10.5 0.5H2.5Z"
        fill="black"
        stroke="#B51078"
        strokeWidth="1.5"
      />
      <rect
        x="2.15333"
        y="6.80666"
        width="12"
        height="10"
        fill={`url(#${patternId})`}
      />
      <defs>
        <pattern
          id={patternId}
          patternContentUnits="objectBoundingBox"
          width="1"
          height="1"
        >
          <use
            xlinkHref={`#${imageId}`}
            transform="matrix(0.000905797 0 0 0.00108696 0.05 0)"
          />
        </pattern>
        <image
          id={imageId}
          width="1105"
          height="920"
          preserveAspectRatio="none"
          xlinkHref="/assets/logo.png"
        />
      </defs>
    </svg>
  );
};

// Free rotate: an almost-closed circular arrow around a tilted image.
export const ToolRotateFree = (props: IconProps) => (
  <svg
    width="28px"
    height="28px"
    viewBox="0 0 28 28"
    {...props}
  >
    <g
      id="ToolRotateFree"
      fill="none"
      fillRule="evenodd"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect
        x="10"
        y="10"
        width="8"
        height="8"
        rx="1"
        fill="currentColor"
        transform="rotate(30 14 14)"
      ></rect>
      <path d="M22.5 11A9 9 0 1 1 19 6.6"></path>
      <path d="M19.5 3.5 19 6.6 22 7.4"></path>
    </g>
  </svg>
);

// Portrait MPR: two small views on top, a large axial below.
export const LayoutAdvancedMprPortrait = (props: IconProps) => (
  <svg
    width="29px"
    height="18px"
    viewBox="0 0 29 18"
    {...props}
  >
    <g
      fill="none"
      stroke="currentColor"
      transform="translate(1, 1)"
    >
      <rect
        x="0"
        y="0"
        width="27"
        height="16.2"
        rx="2"
      ></rect>
      <path d="M0 5.4H27M13.5 0V5.4"></path>
    </g>
  </svg>
);

// Upstream OHIF's 28x28 crop tool icon (#6455), used by Volume Cropping.
export const Crop = (props: IconProps) => (
  <svg
    width="28px"
    height="28px"
    viewBox="0 0 28 28"
    version="1.1"
    xmlns="http://www.w3.org/2000/svg"
    {...props}
  >
    <g
      id="tool-crop"
      stroke="none"
      strokeWidth="1"
      fill="none"
      fillRule="evenodd"
    >
      <rect
        id="Rectangle"
        x="0"
        y="0"
        width="28"
        height="28"
      ></rect>
      <path
        d="M17.954 19.752C18.729 19.752 19.312 19.561 19.705 19.179C20.092 18.797 20.286 18.224 20.286 17.46L20.286 5.144L18.987 5.144L18.987 17.516C18.987 18.194 18.651 18.533 17.978 18.533L11.1 18.531C10.955 18.531 10.826 18.598 10.712 18.733C10.599 18.867 10.544 19.004 10.544 19.144C10.544 19.279 10.599 19.413 10.712 19.548C10.826 19.682 10.955 19.752 11.1 19.752L17.954 19.752ZM9.026 23.125L9.026 10.591C9.026 9.913 9.362 9.574 10.035 9.574L17.021 9.574C17.167 9.574 17.295 9.507 17.409 9.372C17.516 9.238 17.569 9.101 17.569 8.961C17.569 8.821 17.516 8.686 17.409 8.557C17.295 8.423 17.167 8.356 17.021 8.356L9.971 8.356C9.229 8.356 8.668 8.541 8.293 8.912C7.916 9.278 7.727 9.83 7.727 10.567L7.727 23.125L9.026 23.125ZM8.389 24.053C8.688 24.053 8.962 23.978 9.212 23.828C9.455 23.685 9.653 23.488 9.801 23.238C9.952 22.995 10.026 22.72 10.026 22.414C10.026 22.115 9.952 21.84 9.801 21.591C9.653 21.347 9.455 21.151 9.212 21.001C8.962 20.851 8.688 20.776 8.389 20.776C7.932 20.776 7.546 20.935 7.227 21.254C6.908 21.578 6.749 21.965 6.749 22.414C6.749 22.72 6.825 22.995 6.974 23.238C7.118 23.488 7.314 23.685 7.564 23.828C7.807 23.978 8.083 24.053 8.389 24.053ZM19.612 7.223C19.912 7.223 20.187 7.152 20.435 7.008C20.68 6.858 20.876 6.659 21.026 6.409C21.176 6.159 21.251 5.885 21.251 5.585C21.251 5.285 21.176 5.011 21.026 4.761C20.876 4.512 20.68 4.315 20.435 4.171C20.187 4.022 19.912 3.947 19.612 3.947C19.156 3.947 18.77 4.109 18.45 4.434C18.133 4.752 17.973 5.136 17.973 5.585C17.973 5.885 18.049 6.159 18.199 6.409C18.342 6.659 18.539 6.858 18.787 7.008C19.031 7.152 19.307 7.223 19.612 7.223Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="0.4"
        strokeLinejoin="round"
        fillRule="nonzero"
      ></path>
    </g>
  </svg>
);

export const radimalIcons = {
  Crop,
  ToolMonitor,
  ToolRotateFree,
  CloseWindows,
  OpenSavedWindows,
  RadimalPdf,
  // kebab aliases used by menuOptions / menu items
  'tool-monitor': ToolMonitor,
  'close-windows': CloseWindows,
  'open-saved-windows': OpenSavedWindows,
  'tool-rotate-free': ToolRotateFree,
  'layout-advanced-mpr-portrait': LayoutAdvancedMprPortrait,
};
