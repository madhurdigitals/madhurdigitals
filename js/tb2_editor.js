/* Template Builder 2.0 (T1a) - the editor page (template_builder_v2.html).
   Works with js/tb2_engine.js (window.TB2). Saves through listDesignsV2 / getDesignV2 / getDesignVersionsV2 (GET) and
   saveDesignV2 / archiveDesignV2 (POST) into the sheets card_designs_v2 + card_design_parts_v2.
   T1c.3: the old builder (v1) was removed; this is the only Template Builder.
   Unsaved work is kept in this browser (localStorage "tb2_draft:<design id or new>") until it is saved. */
(function () {
"use strict";
/* Icons: Tabler Icons 3.19 (MIT licence, (c) 2020-2024 Pawe\u0142 Kuna, tabler.io/icons), kept in this file so the page needs no icon website. */
const TB2_ICONS={"copy":"<path d=\"M7 7m0 2.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667z\"/> <path d=\"M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1\"/>","dots":"<path d=\"M5 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M19 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/>","triangle":"<path d=\"M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z\"/>","photo":"<path d=\"M15 8h.01\"/> <path d=\"M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12z\"/> <path d=\"M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5\"/> <path d=\"M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3\"/>","pointer":"<path d=\"M7.904 17.563a1.2 1.2 0 0 0 2.228 .308l2.09 -3.093l4.907 4.907a1.067 1.067 0 0 0 1.509 0l1.047 -1.047a1.067 1.067 0 0 0 0 -1.509l-4.907 -4.907l3.113 -2.09a1.2 1.2 0 0 0 -.309 -2.228l-13.582 -3.904l3.904 13.563z\"/>","typography":"<path d=\"M4 20l3 0\"/> <path d=\"M14 20l7 0\"/> <path d=\"M6.9 15l6.9 0\"/> <path d=\"M10.2 6.3l5.8 13.7\"/> <path d=\"M5 20l6 -16l2 0l7 16\"/>","list-details":"<path d=\"M13 5h8\"/> <path d=\"M13 9h5\"/> <path d=\"M13 15h8\"/> <path d=\"M13 19h5\"/> <path d=\"M3 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/> <path d=\"M3 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/>","user-square-rounded":"<path d=\"M12 13a3 3 0 1 0 0 -6a3 3 0 0 0 0 6z\"/> <path d=\"M12 3c7.2 0 9 1.8 9 9s-1.8 9 -9 9s-9 -1.8 -9 -9s1.8 -9 9 -9z\"/> <path d=\"M6 20.05v-.05a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v.05\"/>","square-rounded":"<path d=\"M12 3c7.2 0 9 1.8 9 9s-1.8 9 -9 9s-9 -1.8 -9 -9s1.8 -9 9 -9z\"/>","vector-bezier":"<path d=\"M3 14m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M17 14m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M10 6m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M10 8.5a6 6 0 0 0 -5 5.5\"/> <path d=\"M14 8.5a6 6 0 0 1 5 5.5\"/> <path d=\"M10 8l-6 0\"/> <path d=\"M20 8l-6 0\"/> <path d=\"M3 8m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M21 8m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/>","shield":"<path d=\"M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3\"/>","signature":"<path d=\"M3 17c3.333 -3.333 5 -6 5 -8c0 -3 -1 -3 -2 -3s-2.032 1.085 -2 3c.034 2.048 1.658 4.877 2.5 6c1.5 2 2.5 2.5 3.5 1l2 -3c.333 2.667 1.333 4 3 4c.53 0 2.639 -2 3 -2c.517 0 1.517 .667 3 2\"/>","qrcode":"<path d=\"M4 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/> <path d=\"M7 17l0 .01\"/> <path d=\"M14 4m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/> <path d=\"M7 7l0 .01\"/> <path d=\"M4 14m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z\"/> <path d=\"M17 7l0 .01\"/> <path d=\"M14 14l3 0\"/> <path d=\"M20 14l0 .01\"/> <path d=\"M14 14l0 3\"/> <path d=\"M14 20l3 0\"/> <path d=\"M17 17l3 0\"/> <path d=\"M20 17l0 3\"/>","arrow-back-up":"<path d=\"M9 14l-4 -4l4 -4\"/> <path d=\"M5 10h11a4 4 0 1 1 0 8h-1\"/>","arrow-forward-up":"<path d=\"M15 14l4 -4l-4 -4\"/> <path d=\"M19 10h-11a4 4 0 1 0 0 8h1\"/>","layout-align-left":"<path d=\"M4 4l0 16\"/> <path d=\"M8 9m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z\"/>","layout-align-center":"<path d=\"M12 4l0 5\"/> <path d=\"M12 15l0 5\"/> <path d=\"M6 9m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z\"/>","layout-align-right":"<path d=\"M20 4l0 16\"/> <path d=\"M4 9m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z\"/>","layout-align-top":"<path d=\"M4 4l16 0\"/> <path d=\"M9 8m0 2a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2z\"/>","layout-align-middle":"<path d=\"M4 12l5 0\"/> <path d=\"M15 12l5 0\"/> <path d=\"M9 6m0 2a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2z\"/>","layout-align-bottom":"<path d=\"M4 20l16 0\"/> <path d=\"M9 4m0 2a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2z\"/>","layout-distribute-vertical":"<path d=\"M4 4l0 16\"/> <path d=\"M20 4l0 16\"/> <path d=\"M9 6m0 2a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2z\"/>","layout-distribute-horizontal":"<path d=\"M4 4l16 0\"/> <path d=\"M4 20l16 0\"/> <path d=\"M6 9m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v2a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z\"/>","border-outer":"<path d=\"M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z\"/> <path d=\"M12 8l0 .01\"/> <path d=\"M8 12l0 .01\"/> <path d=\"M12 12l0 .01\"/> <path d=\"M16 12l0 .01\"/> <path d=\"M12 16l0 .01\"/>","zoom-out":"<path d=\"M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\"/> <path d=\"M7 10l6 0\"/> <path d=\"M21 21l-6 -6\"/>","zoom-in":"<path d=\"M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\"/> <path d=\"M7 10l6 0\"/> <path d=\"M10 7l0 6\"/> <path d=\"M21 21l-6 -6\"/>","arrows-maximize":"<path d=\"M16 4l4 0l0 4\"/> <path d=\"M14 10l6 -6\"/> <path d=\"M8 20l-4 0l0 -4\"/> <path d=\"M4 20l6 -6\"/> <path d=\"M16 20l4 0l0 -4\"/> <path d=\"M14 14l6 6\"/> <path d=\"M8 4l-4 0l0 4\"/> <path d=\"M4 4l6 6\"/>","chevron-up":"<path d=\"M6 15l6 -6l6 6\"/>","chevron-down":"<path d=\"M6 9l6 6l6 -6\"/>","lock-open":"<path d=\"M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z\" /><path d=\"M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0\" /><path d=\"M8 11v-5a4 4 0 0 1 8 0\" />","lock":"<path d=\"M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6z\"/> <path d=\"M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0\"/> <path d=\"M8 11v-4a4 4 0 1 1 8 0v4\"/>","eye":"<path d=\"M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\"/> <path d=\"M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6\"/>","circle-check":"<path d=\"M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\"/> <path d=\"M9 12l2 2l4 -4\"/>","plus":"<path d=\"M12 5l0 14\"/> <path d=\"M5 12l14 0\"/>","x":"<path d=\"M18 6l-12 12\"/> <path d=\"M6 6l12 12\"/>","align-left":"<path d=\"M4 6l16 0\"/> <path d=\"M4 12l10 0\"/> <path d=\"M4 18l14 0\"/>","align-center":"<path d=\"M4 6l16 0\"/> <path d=\"M8 12l8 0\"/> <path d=\"M6 18l12 0\"/>","align-right":"<path d=\"M4 6l16 0\"/> <path d=\"M10 12l10 0\"/> <path d=\"M6 18l14 0\"/>","square":"<path d=\"M3 3m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z\"/>","vector":"<path d=\"M3 3m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M17 3m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M17 17m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M3 17m0 1a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1z\"/> <path d=\"M5 7l0 10\"/> <path d=\"M19 7l0 10\"/> <path d=\"M7 5l10 0\"/> <path d=\"M7 19l10 0\"/>","circle":"<path d=\"M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\"/>","line":"<path d=\"M6 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/> <path d=\"M18 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/> <path d=\"M7.5 16.5l9 -9\"/>","sun":"<path d=\"M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\"/> <path d=\"M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7\"/>","rosette":"<path d=\"M5 7.2a2.2 2.2 0 0 1 2.2 -2.2h1a2.2 2.2 0 0 0 1.55 -.64l.7 -.7a2.2 2.2 0 0 1 3.12 0l.7 .7c.412 .41 .97 .64 1.55 .64h1a2.2 2.2 0 0 1 2.2 2.2v1c0 .58 .23 1.138 .64 1.55l.7 .7a2.2 2.2 0 0 1 0 3.12l-.7 .7a2.2 2.2 0 0 0 -.64 1.55v1a2.2 2.2 0 0 1 -2.2 2.2h-1a2.2 2.2 0 0 0 -1.55 .64l-.7 .7a2.2 2.2 0 0 1 -3.12 0l-.7 -.7a2.2 2.2 0 0 0 -1.55 -.64h-1a2.2 2.2 0 0 1 -2.2 -2.2v-1a2.2 2.2 0 0 0 -.64 -1.55l-.7 -.7a2.2 2.2 0 0 1 0 -3.12l.7 -.7a2.2 2.2 0 0 0 .64 -1.55v-1\"/>","brush":"<path d=\"M3 21v-4a4 4 0 1 1 4 4h-4\"/> <path d=\"M21 3a16 16 0 0 0 -12.8 10.2\"/> <path d=\"M21 3a16 16 0 0 1 -10.2 12.8\"/> <path d=\"M10.6 9a9 9 0 0 1 4.4 4.4\"/>","icons":"<path d=\"M6.5 6.5m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0\"/> <path d=\"M2.5 21h8l-4 -7z\"/> <path d=\"M14 3l7 7\"/> <path d=\"M14 10l7 -7\"/> <path d=\"M14 14h7v7h-7z\"/>","file-plus":"<path d=\"M14 3v4a1 1 0 0 0 1 1h4\"/> <path d=\"M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z\"/> <path d=\"M12 11l0 6\"/> <path d=\"M9 14l6 0\"/>","folder-open":"<path d=\"M5 19l2.757 -7.351a1 1 0 0 1 .936 -.649h12.307a1 1 0 0 1 .986 1.164l-.996 5.211a2 2 0 0 1 -1.964 1.625h-14.026a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v2\"/>","device-floppy":"<path d=\"M6 4h10l4 4v10a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2\"/> <path d=\"M12 14m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/> <path d=\"M14 4l0 4l-6 0l0 -4\"/>","history":"<path d=\"M12 8l0 4l2 2\"/> <path d=\"M3.05 11a9 9 0 1 1 .5 4m-.5 5v-5h5\"/>","trash":"<path d=\"M4 7l16 0\"/> <path d=\"M10 11l0 6\"/> <path d=\"M14 11l0 6\"/> <path d=\"M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12\"/> <path d=\"M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3\"/>","restore":"<path d=\"M3.06 13a9 9 0 1 0 .49 -4.087\"/> <path d=\"M3 4.001v5h5\"/> <path d=\"M12 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/>","alert-triangle":"<path d=\"M12 9v4\"/> <path d=\"M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z\"/> <path d=\"M12 16h.01\"/>","check":"<path d=\"M5 12l5 5l10 -10\"/>","search":"<path d=\"M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\"/> <path d=\"M21 21l-6 -6\"/>","adjustments-horizontal":"<path d=\"M14 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/> <path d=\"M4 6l8 0\"/> <path d=\"M16 6l4 0\"/> <path d=\"M8 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/> <path d=\"M4 12l2 0\"/> <path d=\"M10 12l10 0\"/> <path d=\"M17 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\"/> <path d=\"M4 18l11 0\"/> <path d=\"M19 18l1 0\"/>","help":"<path d=\"M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\"/> <path d=\"M12 17l0 .01\"/> <path d=\"M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4\"/>","maximize":"<path d=\"M4 8v-2a2 2 0 0 1 2 -2h2\"/> <path d=\"M4 16v2a2 2 0 0 0 2 2h2\"/> <path d=\"M16 4h2a2 2 0 0 1 2 2v2\"/> <path d=\"M16 20h2a2 2 0 0 0 2 -2v-2\"/>","minimize":"<path d=\"M15 19v-2a2 2 0 0 1 2 -2h2\"/> <path d=\"M15 5v2a2 2 0 0 0 2 2h2\"/> <path d=\"M5 15h2a2 2 0 0 1 2 2v2\"/> <path d=\"M5 9h2a2 2 0 0 0 2 -2v-2\"/>","stack-2":"<path d=\"M12 4l-8 4l8 4l8 -4l-8 -4\"/> <path d=\"M4 12l8 4l8 -4\"/> <path d=\"M4 16l8 4l8 -4\"/>","database":"<path d=\"M12 6m-8 0a8 3 0 1 0 16 0a8 3 0 1 0 -16 0\"/> <path d=\"M4 6v6a8 3 0 0 0 16 0v-6\"/> <path d=\"M4 12v6a8 3 0 0 0 16 0v-6\"/>","minus":"<path d=\"M5 12l14 0\"/>","palette":"<path d=\"M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25\"/> <path d=\"M8.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M12.5 7.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M16.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/>","color-picker":"<path d=\"M11 7l6 6\"/> <path d=\"M4 16l11.7 -11.7a1 1 0 0 1 1.4 0l2.6 2.6a1 1 0 0 1 0 1.4l-11.7 11.7h-4v-4z\"/>","grip-vertical":"<path d=\"M9 5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M9 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M9 19m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M15 5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M15 12m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/> <path d=\"M15 19m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\"/>","building":"<path d=\"M3 21l18 0\"/> <path d=\"M9 8l1 0\"/> <path d=\"M9 12l1 0\"/> <path d=\"M9 16l1 0\"/> <path d=\"M14 8l1 0\"/> <path d=\"M14 12l1 0\"/> <path d=\"M14 16l1 0\"/> <path d=\"M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16\"/>"};
const E = window.TB2;
if (!E) {   // the engine file did not load: say so instead of a broken page
  const say = () => { const m = document.getElementById("mdMain"); if (m) m.insertAdjacentHTML("afterbegin", '<p class="tb2-banner">The card engine did not load. Please refresh the page (Ctrl+F5).</p>'); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", say); else say();
  return;
}
const $ = id => document.getElementById(id);
const esc = E.esc;
const ic = n => `<svg class="tb2-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${TB2_ICONS[n] || ""}</svg>`;
const TYPE_ICON = { shape: "triangle", image: "photo", text: "typography", rows: "list-details", photo: "user-square-rounded", rect: "square", path: "vector", logo: "shield", sign: "signature",
  qr: "qrcode", ellipse: "circle", line: "line", rays: "sun", burst: "rosette", splash: "brush", icon: "icons" };

/* ---------- state ---------- */
const st = { id: "", version: 0, viewing: 0, name: "", cardType: "student", school: "", useFor: "school", dirty: false, saving: false, schools: [] };
let design = E.starter("blank");
let side = "front", selIds = [], sIdx = 0, guides = true, showNames = false, hist = [], fut = [], lastInfo = {}, idSeq = 0;
let preview = E.SAMPLE_SCHOOLS[0];
let samples = E.SAMPLES;
const scene = () => ({ w: design.w, h: design.h, objs: design[side] });
const objs = () => design[side];
const byId = id => objs().find(o => o.id === id);
const newId = p => (p + "_" + Date.now().toString(36) + (++idSeq).toString(36)).slice(0, 60);
const DRAFT = "tb2_draft:";

function toast(m, kind) { if (window.mdLayout && window.mdLayout.toast) window.mdLayout.toast(m, kind); }
function setStatus(text, kind) { const s = $("tb2Status"); s.textContent = text; s.className = "tb2-status" + (kind ? " is-" + kind : ""); }
function showStatus() {
  const dc = $("tb2Discard"); if (dc) dc.hidden = !st.dirty || st.saving;   // L1.1
  if (st.saving) return setStatus("Saving…");
  if (st.dirty) return setStatus("Unsaved changes", "dirty");
  if (st.id) return setStatus(st.viewing ? `Version ${st.viewing} (newest is ${st.version})` : `Saved · version ${st.version}`, st.viewing ? "dirty" : "saved");
  setStatus("New design");
}
function markDirty() { st.dirty = true; showStatus(); saveDraftSoon(); }
function snap() { hist.push(JSON.stringify(design)); if (hist.length > 100) hist.shift(); fut = []; markDirty(); }

/* ---------- crash draft (this computer only) ---------- */
let draftTimer = null;
function draftKey(id) { return DRAFT + (id || "new"); }
function saveDraftSoon() { clearTimeout(draftTimer); draftTimer = setTimeout(saveDraft, 1200); }
function saveDraft() {
  if (!st.dirty) return;   // nothing unsaved (a timer can fire after a save)
  try { localStorage.setItem(draftKey(st.id), JSON.stringify({ at: Date.now(), id: st.id, base: st.version, name: st.name, cardType: st.cardType, school: st.school, design })); } catch (e) { /* storage full or blocked: nothing to do */ }
}
function readDraft(id) { try { const d = JSON.parse(localStorage.getItem(draftKey(id)) || "null"); return d && d.design && !E.validate(d.design) ? d : null; } catch (e) { return null; } }
function clearDraft(id) { try { localStorage.removeItem(draftKey(id)); } catch (e) { /* ignore */ } }

/* ---------- dialogs ---------- */
let lastFocus = null;
function openDlg(id) { lastFocus = document.activeElement; const d = $(id); d.hidden = false; const f = d.querySelector("input,button,select"); if (f) setTimeout(() => f.focus(), 0); }
function closeDlg(id) { $(id).hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
const impBusy = id => id === "tb2ImpDlg" && !!(window.TB2I && window.TB2I.busy);   // I2b: an import being read or uploaded is not closed by a stray click / Esc
document.addEventListener("click", e => { const c = e.target.closest("[data-close]"); if (c) closeDlg(c.closest(".tb2-dlg").id); else if (e.target.classList && e.target.classList.contains("tb2-dlg") && e.target.id !== "tb2MsgDlg" && e.target.id !== "tb2NameDlg" && !impBusy(e.target.id)) closeDlg(e.target.id); });
document.addEventListener("keydown", e => { if (e.key !== "Escape") return; const d = [...document.querySelectorAll(".tb2-dlg")].find(x => !x.hidden); if (d && d.id !== "tb2MsgDlg" && d.id !== "tb2NameDlg" && !impBusy(d.id)) closeDlg(d.id); });
// ask(title, text, [{label, value, primary}]) -> the chosen value
function ask(title, text, buttons) {
  return new Promise(resolve => {
    $("tb2MsgTitle").textContent = title; $("tb2MsgText").textContent = text;
    $("tb2MsgActs").innerHTML = buttons.map((b, i) => `<button type="button" class="md-btn ${b.primary ? "md-btn--primary" : "md-btn--secondary"}" data-i="${i}">${esc(b.label)}</button>`).join("");
    $("tb2MsgActs").onclick = e => { const b = e.target.closest("[data-i]"); if (!b) return; closeDlg("tb2MsgDlg"); resolve(buttons[+b.dataset.i].value); };
    openDlg("tb2MsgDlg");
  });
}
// L1.2: ask for a design name (Save, Save a copy, a name already used) -> the name, or null
function askName(o) {
  return new Promise(res => {
    const inp = $("tb2NameInput"), err = $("tb2NameErr"), form = $("tb2NameForm");
    $("tb2NameTitle").textContent = o.title || "Name this design"; $("tb2NameText").textContent = o.text || "";
    $("tb2NameOk").textContent = o.ok || "Save"; inp.value = o.value || "";
    const bad = m => { err.textContent = m || ""; inp.setAttribute("aria-invalid", m ? "true" : "false"); };
    bad(o.error || "");
    const done = v => { form.onsubmit = null; closeDlg("tb2NameDlg"); res(v); };
    form.onsubmit = e => { e.preventDefault(); const v = inp.value.replace(/\s+/g, " ").trim().slice(0, 80); if (!v) { bad("Type a name for this design."); inp.focus(); return; } done(v); };
    $("tb2NameCancel").onclick = () => done(null);
    inp.onkeydown = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(null); } };
    openDlg("tb2NameDlg"); setTimeout(() => { try { inp.focus(); inp.select(); } catch (e) { /* ignore */ } }, 0);
  });
}
function nameHint() { return `${st.basedOn ? `Based on "${st.basedOn}". ` : ""}A name that says what it is, for example "${(previewCode ? (preview.short || preview.name) + " " : "")}${kind() === "staff" ? "Staff" : "Student"} card ${new Date().getFullYear()}". Each name is used once ${previewCode && st.useFor === "school" ? "for this school" : "for all your schools"}.`; }
const tell = (title, text) => ask(title, text, [{ label: "OK", value: true, primary: true }]);
// a failure says what went wrong and offers Try again (T1b.2)
async function failRetry(title, text, again) { if ((await ask(title, text, [{ label: "Close", value: false }, { label: "Try again", value: true, primary: true }])) && again) return again(); }
/* ---------- waiting: a bar at the top of the work area (with % when known) and a loading layer over the card (T1b.2) ---------- */
let busyTok = 0;
function busy(text, pct) {
  const b = $("tb2Busy"); if (!b) return 0;
  if (text == null) { b.hidden = true; return 0; }
  b.hidden = false; b.querySelector(".tb2-busytxt").textContent = text;
  const bar = b.querySelector(".tb2-busybar"); bar.classList.toggle("is-loop", pct == null); bar.firstElementChild.style.width = (pct == null ? 35 : Math.max(2, Math.min(100, pct))) + "%";
  return ++busyTok;
}
function busyDone(tok) { if (!tok || tok === busyTok) busy(null); }
let loadTok = 0;
function loading(text) { const l = $("tb2Loading"); if (!l) return 0; if (text == null) { l.hidden = true; return 0; } l.hidden = false; l.querySelector("span").textContent = text; return ++loadTok; }
function loadingDone(tok) { if (!tok || tok === loadTok) loading(null); }
async function okToLeave() {
  if (!st.dirty) return true;
  return await ask("Unsaved changes", "This design has changes that are not saved. They are kept on this computer as a draft, but not in the system.",
    [{ label: "Cancel", value: false }, { label: "Continue without saving", value: true, primary: true }]);
}

/* ---------- server ---------- */
async function apiGet(p) {
  const r = await fetch(API_URL + "?" + new URLSearchParams(p).toString());
  return await r.json();
}
async function apiPost(body) {
  if (typeof postToApi === "function") return await postToApi(body);
  const r = await fetch(API_URL, { method: "POST", body: JSON.stringify(body) });
  return await r.json();
}
const NET_ERR = "Couldn't reach the server. Check the internet connection and try again.";

/* ---------- preview school + sample people (T1b): your own schools, or made-up ones ---------- */
let previewCode = "";                 // "" = a made-up school
const brandCache = {};                // school code -> getSchoolBrandV2 answer
const logoPx = {};                    // logo link -> its width in pixels (for the "prints sharply" check)
let realSamples = null;               // { code, ct, list }
const kind = () => st.cardType === "student" ? "student" : "staff";
function hex6(c) { c = String(c || "").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c.slice(1).split("").map(x => x + x).join(""); return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : ""; }
function initials(name) { const w = String(name || "").replace(/[^A-Za-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean); return (w.length > 1 ? w.map(x => x[0]).join("") : (w[0] || "").slice(0, 3)).toUpperCase().slice(0, 4); }
function schoolFromBrand(b) {
  const c1 = hex6(b.card_color) || "#1b3a8c", ct = kind();
  const cardText = { card_name: b.brand.card_name || "", card_addr: b.brand.card_addr || "", card_tel: b.brand.card_tel || "", card_mail: b.brand.card_mail || "", card_web: b.brand.card_web || "" };
  return { id: b.school, real: true, name: cardText.card_name || b.school_name, short: b.brand.short_name || initials(b.school_name), addr: cardText.card_addr || b.address, tel: cardText.card_tel || b.contact, mail: cardText.card_mail, web: cardText.card_web, cardText,
    c1, c2: hex6(b.brand.c2) || E.shade(c1, 45), c3: hex6(b.brand.c3) || E.shade(c1, -45), colorsSet: !!(hex6(b.brand.c2) && hex6(b.brand.c3)),
    session: b.session, logo: (brandPend[b.school] || {}).logo || b.logo, signUrl: (brandPend[b.school] || {}).sign || b.brand.sign, sign: !!((brandPend[b.school] || {}).sign || b.brand.sign),
    fields: (ct === "student" ? b.fields : b.staff_fields).slice(), map: Object.assign({}, (b.brand.field_map || {})[ct] || {}), guessed: {},
    sides: Number(b.card_sides) === 1 ? 1 : 2 };   // L1: 1 = this school's cards are front only
}
// L1: a front-only school sees (and later prints) only the front; the back stays in the design for other schools
function applySides() {
  const one = preview && preview.sides === 1, bk = document.querySelector('[data-side="back"]');
  if (bk) { bk.hidden = one; bk.title = one ? "" : "Back side"; }
  const note = $("tb2SidesNote"); if (note) note.hidden = !one;
  if (one && side === "back") { side = "front"; selIds = []; document.querySelectorAll("[data-side]").forEach(x => x.setAttribute("aria-pressed", x.dataset.side === "front")); return true; }
  return false;
}
function measureLogo(url) {
  if (!E.imgOk(url) || logoPx[url] !== undefined) return;
  logoPx[url] = 0; const i = new Image();
  i.onload = () => { logoPx[url] = i.naturalWidth || 0; if (preview.logo === url) checks(); };
  i.onerror = () => { logoPx[url] = -1; if (preview.logo === url) checks(); };
  i.src = url;
}
// v = "s:<code>" for one of your schools, "m:0" for the made-up school
async function choosePreview(v) {
  if (previewCode && (!v || v.slice(2).toLowerCase() !== previewCode.toLowerCase())) { delete brandPend[previewCode]; brandDirty = false; }   // another school: unsaved changes of the old one are dropped
  // L1.2: one school at a time: a design of another school is never carried over (and so never moved to this school by Save)
  const toCode = v && v.startsWith("s:") ? v.slice(2).toLowerCase() : "";
  if (st.school && st.school.toLowerCase() !== toCode) { clearDraft(""); loadInto(E.starter("blank"), {}); setUrl(); }
  if (!v || v.startsWith("m:")) { previewCode = ""; preview = E.SAMPLE_SCHOOLS[+String(v || "m:0").slice(2)] || E.SAMPLE_SCHOOLS[0]; schoolBox(); applySides(); setSamples(); draw(); brandPanel(); banner(); return; }
  const code = v.slice(2);
  let b = brandCache[code];
  const sch = findSchool(code), lt = loading(`Loading ${sch ? sch.name : code}…`);
  try {
    if (!b) {
      try { b = await apiGet({ action: "getSchoolBrandV2", school: code }); } catch (e) { b = { error: NET_ERR }; }
      if (!b || b.error || b.auth_error) { loadingDone(lt); schoolBox(); return failRetry("School details not loaded", (b && (b.error || b.message)) || NET_ERR, () => choosePreview(v)); }
      brandCache[code] = b;
    }
    previewCode = code; preview = schoolFromBrand(b); measureLogo(b.logo); autoGuess(); schoolBox(); applySides(); setSamples(); draw(); brandPanel(); banner();
    if (kind() === "student" && !(realSamples && realSamples.code === code)) loading(`Loading students of ${preview.name}…`);
    await autoReal(code);
  } finally { loadingDone(lt); loadingDone(loadTok); }
}
// the school as a design sees it: a design with Own colours (palette) keeps them for every school (T1b.3)
function pvFor(d) { const p = d && d.palette; return p ? Object.assign({}, preview, { c1: p.c1, c2: p.c2, c3: p.c3, colorsSet: true }) : preview; }
const pv = () => pvFor(design);
// L1.2: one school at a time, like the other pages: the school's name and Change school
function schoolBox() {
  const n = $("tb2SchoolName"), b = $("tb2ChangeSchoolBtn"); if (!n) return;
  n.textContent = previewCode ? preview.name : "Made-up school"; n.title = previewCode ? "The school you are designing for" : "Made-up details: designs here are for all your schools";
  if (b) b.hidden = isSchoolLogin() || (!st.schools.length && !previewCode);
}
async function changeSchool() {
  if (st.dirty || brandDirty) {
    const a = await ask("Unsaved changes", `This design has changes that are not saved${brandDirty ? ", also the school's details (logo, signature, colours…)" : ""}. What should happen to them before you change school?`,
      [{ label: "Keep working", value: "" }, { label: "Discard changes", value: "drop" }, { label: "Save the design first", value: "save", primary: true }]);
    if (!a) return;
    if (a === "save") { await save(); if (st.dirty || brandDirty) return; }
    else {
      if (previewCode) delete brandPend[previewCode];
      brandDirty = false; clearDraft(st.id || ""); st.dirty = false;
      if (st.id) await openDesign(st.id); else { loadInto(E.starter("blank"), {}); refreshPreview(); setUrl(); }
    }
  }
  await showStart(1);
}
// real students of the school, loaded by themselves (silently made-up when this login can't see students)
async function autoReal(code) {
  if (!code || kind() !== "student") return;
  if (realSamples && realSamples.code === code) { if (!(samples[sIdx] && samples[sIdx].real)) { sIdx = firstReal(); setSamples(); draw(); } return; }   // already loaded: show one
  let res; try { res = await apiGet({ action: "getPreviewSamples", school: code }); } catch (e) { return; }
  if (!res || res.error || res.auth_error || !res.samples || !res.samples.length || previewCode !== code) return;
  realSamples = { code, ct: "student", list: res.samples.map((x, i) => toSample(res.headers, x.row, x.reasons, i)) };
  sIdx = E.SAMPLES.length; setSamples(); draw();
}
/* ---------- automatic field matching (T1b.1): the usual names first, then a best guess for unusual ones ---------- */
function usedMeanings() {
  const u = [];
  design.front.concat(design.back).forEach(o => { if (o.hidden) return; if (o.type === "text" && o.bind && !o.bind.startsWith("brand:")) u.push(o.bind); if (o.type === "rows") u.push(...o.rows); });
  return [...new Set(u)].filter(m => !["class_section", "student_id"].includes(m) && !/^f_/.test(m));
}
function autoGuess() {
  if (!preview.real) return;
  const taken = new Set(Object.values(preview.map).filter(Boolean));
  E.MEANINGS[kind()].forEach(m => { const f = Object.prototype.hasOwnProperty.call(preview.map, m) ? null : E.fieldFor(preview, m); if (f) taken.add(f); });
  for (const m of usedMeanings()) {
    if (Object.prototype.hasOwnProperty.call(preview.map, m) || E.fieldFor(preview, m)) continue;
    const g = E.guessField(preview.fields, m, taken);
    if (g) { preview.map[m] = g; preview.guessed[m] = true; taken.add(g); }
  }
}
function savedMap() { const b = brandCache[previewCode]; return (b && b.brand.field_map && b.brand.field_map[kind()]) || {}; }
function matchBar() {
  const bar = $("tb2Match"); if (!bar) return;
  if (!preview.real) { bar.hidden = true; return; }
  const used = usedMeanings(); if (!used.length) { bar.hidden = true; return; }
  const ok = [], guess = [], none = [], off = [];
  for (const m of used) {
    if (Object.prototype.hasOwnProperty.call(preview.map, m) && preview.map[m] === "") { off.push(m); continue; }
    const f = E.fieldFor(preview, m); if (!f) none.push(m); else if (preview.guessed[m]) guess.push(m); else ok.push(m);
  }
  const pick = m => { const cur = Object.prototype.hasOwnProperty.call(preview.map, m) ? (preview.map[m] === "" ? "none" : preview.map[m]) : (E.fieldFor(preview, m) || "");
    return `<select data-match="${m}" aria-label="${esc(E.MEAN[m] || m)}"><option value="">Choose…</option>${preview.fields.map(f => `<option value="${esc(f)}" ${cur === f ? "selected" : ""}>${esc(f)}</option>`).join("")}<option value="none" ${cur === "none" ? "selected" : ""}>Not on this school's cards</option></select>`; };
  const changed = JSON.stringify(preview.map) !== JSON.stringify(savedMap());
  const canSave = brandCache[previewCode] && brandCache[previewCode].can_edit;
  let h = `<b>${ok.length + guess.length} of ${used.length - off.length} fields matched${!none.length && !guess.length ? " ✓" : ""}</b>`;
  if (none.length) h += ` · Needs you: ` + none.map(m => `<span class="tb2-mitem">${esc(E.MEAN[m] || m)} ${pick(m)}</span>`).join(" ");
  if (guess.length) h += ` · Please check: ` + guess.map(m => `<span class="tb2-mitem">${esc(E.MEAN[m] || m)} = ${pick(m)}</span>`).join(" ");
  if (changed && canSave) h += `<span class="tb2-mnote">Saved for this school when you save the design</span>`;
  bar.innerHTML = h; bar.className = "tb2-matchbar" + (none.length || guess.length ? " is-warn" : ""); bar.hidden = false;
}
function refreshPreview() { if (previewCode && brandCache[previewCode]) { const keep = { c2: preview.c2, c3: preview.c3, short: preview.short, name: preview.name, addr: preview.addr, tel: preview.tel, mail: preview.mail, web: preview.web, cardText: preview.cardText }; preview = schoolFromBrand(brandCache[previewCode]); if (brandDirty) Object.assign(preview, keep); autoGuess(); } applySides(); setSamples(); draw(); }
function setSamples() {
  const ct = kind(), made = ct === "student" ? E.SAMPLES : E.SAMPLES_STAFF;
  const real = realSamples && realSamples.code === previewCode && realSamples.ct === ct ? realSamples.list : null;
  if (real) real.forEach(fillMeanings);
  samples = made.concat(real || []);
  if (sIdx >= samples.length) sIdx = 0;
  $("tb2Sample").innerHTML = `<optgroup label="Made up">${made.map((s, i) => `<option value="${i}">${esc(s.k)}</option>`).join("")}</optgroup>` +
    (real ? `<optgroup label="Real ${ct === "student" ? "students" : "staff"}">${real.map((s, i) => `<option value="${made.length + i}">${esc(s.k)}</option>`).join("")}</optgroup>`
          : previewCode && ct === "student" ? `<option value="load">Load real students…</option>` : "");
  $("tb2Sample").value = String(sIdx);
  const c = $("tb2Count"); if (c) c.textContent = `${sIdx + 1} / ${samples.length}`;
}
// a real student's values for each meaning follow the school's current matching (changed matches show at once)
function fillMeanings(s) { const c = s._cells || {}; for (const m of Object.keys(E.MEAN)) { if (m === "student_id") continue; const f = E.fieldFor(preview, m); s[m] = f ? (c[E.normF(f)] || "") : ""; } }
function setSamplesKeep() { setSamples(); draw(); }
function flip(d) { if (!samples.length) return; sIdx = (sIdx + d + samples.length) % samples.length; setSamples(); draw(); }
function toSample(headers, row, reasons, i) {
  const H = headers.map(h => E.normF(h));
  const cell = name => { const j = H.indexOf(E.normF(name)); const v = j < 0 ? "" : row[j]; return String(v === undefined || v === null ? "" : v).trim(); };
  const s = { k: ((reasons && reasons.length ? reasons.join(" · ") : "Student " + (i + 1)) + "").slice(0, 60), real: true };
  for (const f of preview.fields) s["f_" + E.normF(f)] = cell(f);
  // a school field holding a picture link (full https link, or "public_id|version" like Photo_Link) can feed a photo frame (T1b.5)
  for (const f of preview.fields) { const v = s["f_" + E.normF(f)]; const u = /^https:\/\//.test(v) ? v : /^[\w-]+(\/[\w.-]+)+(\|\d+)?$/.test(v) && typeof getPhotoUrl === "function" ? getPhotoUrl(v, "c_fill,g_face,w_480,h_560") : "";
    if (u) Object.defineProperty(s, "img_f_" + E.normF(f), { value: u }); }
  Object.defineProperty(s, "_cells", { value: Object.fromEntries(H.map((h, j) => [h, String(row[j] === undefined || row[j] === null ? "" : row[j]).trim()])), enumerable: false });
  for (const m of Object.keys(E.MEAN)) { const f = E.fieldFor(preview, m); if (f) s[m] = cell(f); }
  s.class = cell("Class"); s.section = cell("Section"); s.student_id = cell("Student_ID") || cell("Student ID");
  const link = cell("Photo_Link"); s.photoUrl = link && typeof getPhotoUrl === "function" ? getPhotoUrl(link, "c_fill,g_face,w_480,h_560") : "";
  return s;
}
async function loadReal() {
  const code = previewCode; if (!code) return;
  $("tb2Sample").value = String(sIdx);
  let res; try { res = await apiGet({ action: "getPreviewSamples", school: code }); } catch (e) { res = { error: NET_ERR }; }
  if (!res || res.error || res.auth_error) {
    await tell("Real students not loaded", res && res.auth_error === "missing_permission" ? "Real students need the Add, Manage, Print, Export or Photos permission. Made-up students work for everyone." : ((res && (res.error || res.message)) || NET_ERR));
    return;
  }
  if (!res.samples || !res.samples.length) { toast("This school has no students yet"); return; }
  realSamples = { code, ct: "student", list: res.samples.map((x, i) => toSample(res.headers, x.row, x.reasons, i)) };
  const first = (kind() === "student" ? E.SAMPLES : E.SAMPLES_STAFF).length;
  sIdx = first; setSamples(); draw(); toast(`${realSamples.list.length} real students loaded (of ${res.total})`);
}

/* ---------- School details for cards: logo, colours, short name, signature, field matching (T1b) ---------- */
// Option A (T1b.5): changes to the school's details (logo, signature, colours, name on card, field matching) are kept here
// and saved for the school only when the design is saved; leaving without saving drops them
let brandDirty = false; var brandPend = {};   // var: read by schoolFromBrand above
function brandChanged() { brandDirty = true; markDirty();
  const n = document.querySelector(".tb2-savewith"); if (n && !n.classList.contains("is-on")) { n.classList.add("is-on"); n.insertAdjacentHTML("afterbegin", "<b>Not saved yet.</b> "); } }
function brandPanel() {
  const box = $("tb2BrandBox"); if (!box || sidePanel !== "brand") return;
  if (!previewCode) { box.innerHTML = `<p class="tb2-note">Pick one of your schools in the <b>School</b> box (top) to see and change its details for cards.</p>`; return; }
  const b = brandCache[previewCode]; if (!b) { box.innerHTML = `<p class="tb2-hint">Loading…</p>`; return; }
  const ed = b.can_edit, dis = ed ? "" : " disabled", ct = kind(), s = preview;
  const px = logoPx[b.logo], need = 330;
  let h = `<div class="tb2-brand"><p class="tb2-hint"><b>${esc(b.school_name)}</b>${ed ? "" : " · you can look but not change these"}</p>`;
  h += `<h3>Logo</h3><div class="tb2-brandimg">${E.imgOk(b.logo) ? `<img src="${esc(b.logo)}" alt="Logo of ${esc(b.school_name)}">` : `<span>No logo yet</span>`}</div>`;
  if (E.imgOk(b.logo) && px > 0) h += `<p class="tb2-hint">${px} px wide${px < need ? " · <b>too small to print sharply</b> (about " + need + " px or more)" : " · prints sharply"}</p>`;
  if (b.logo && !/^https:\/\/res\.cloudinary\.com\//.test(b.logo)) h += `<p class="tb2-note is-warn">This logo is a link to another website. Upload it here so it always prints.</p>`;
  h += `<div class="tb2-row"><label class="tb2-btn tb2-file" data-upbtn="logo"${dis}><span class="tb2-uptxt" data-idle="Upload logo">Upload logo</span><input type="file" accept="image/png,image/jpeg,image/webp" id="tb2LogoFile"${dis}></label><label class="tb2-tog"><input type="checkbox" id="tb2LogoWhite"${dis}> Remove white background</label></div>`;
  h += `<p class="tb2-hint">One logo for the school: the school's login page uses it too.</p>`;
  // T1b.3: how the school's name, address and phone are written on cards (the school record stays as it is)
  const ctx = s.cardText || {};
  h += `<h3>Written on the card</h3><p class="tb2-hint">Only if cards need it written differently from the school record (for example R.A.V. Public School). Empty = as in the record. The record is not changed.</p>` +
    `<label class="tb2-lab">Name on card<input type="text" id="tb2CardName" maxlength="120" value="${esc(ctx.card_name || "")}" placeholder="${esc(b.school_name)}"${dis}></label>` +
    `<label class="tb2-lab">Address on card<input type="text" id="tb2CardAddr" maxlength="200" value="${esc(ctx.card_addr || "")}" placeholder="${esc(b.address || "")}"${dis}></label>` +
    `<label class="tb2-lab">Phone on card<input type="text" id="tb2CardTel" maxlength="60" value="${esc(ctx.card_tel || "")}" placeholder="${esc(b.contact || "")}"${dis}></label>` +
    `<label class="tb2-lab">Email<input type="email" id="tb2CardMail" maxlength="80" value="${esc(ctx.card_mail || "")}" placeholder="info@school.in"${dis}></label><p class="tb2-hint tb2-err" id="tb2CardMailBad" hidden>This doesn't look like an email address (name@school.in): not used until it does.</p>` +
    `<label class="tb2-lab">Website<input type="text" id="tb2CardWeb" maxlength="100" value="${esc(ctx.card_web || "")}" placeholder="www.school.in"${dis}></label><p class="tb2-hint tb2-err" id="tb2CardWebBad" hidden>This doesn't look like a website (www.school.in): not used until it does.</p>` +
    `<p class="tb2-hint">Email and website are optional; QR codes with the school's details use them.</p>`;
  h += `<h3>Colours</h3><div class="tb2-colors"><label>Colour 1<input type="color" value="${esc(s.c1)}" disabled title="Change it in Schools (card colour)"></label><label>Colour 2<input type="color" id="tb2C2" value="${esc(s.c2)}"${dis}></label><label>Colour 3<input type="color" id="tb2C3" value="${esc(s.c3)}"${dis}></label></div>`;
  h += `<div class="tb2-row" style="margin-top:6px"><button type="button" class="tb2-btn" id="tb2Suggest"${dis || (E.imgOk(b.logo) ? "" : " disabled")}>Suggest from the logo</button></div>`;
  if (!s.colorsSet) h += `<p class="tb2-hint">Not chosen yet: shades of colour 1 are used.</p>`;
  h += `<h3>Short name</h3><label class="tb2-lab"><input type="text" id="tb2Short" maxlength="8" value="${esc(s.short)}"${dis}></label><p class="tb2-hint">Shown on the stand-in badge when there is no logo.</p>`;
  h += `<h3>Principal signature</h3><div class="tb2-brandimg">${E.imgOk(b.brand.sign) ? `<img src="${esc(b.brand.sign)}" alt="Principal signature">` : `<span>No signature yet</span>`}</div>`;
  h += `<label class="tb2-btn tb2-file" data-upbtn="sign"${dis}><span class="tb2-uptxt" data-idle="Upload signature">Upload signature</span><input type="file" accept="image/png,image/jpeg,image/webp" id="tb2SignFile"${dis}></label><p class="tb2-hint">The white paper around it is removed automatically.</p>`;
  h += `<h3>Session</h3><p class="tb2-hint">${b.session ? "<b>" + esc(b.session) + "</b> (the school's active session; it changes by itself in a new session)" : "Not set: set it in Schools."}</p>`;
  // field matching for this card type
  const used = new Set(); design.front.concat(design.back).forEach(o => { if (o.bind && !o.bind.startsWith("brand:")) used.add(o.bind); if (o.rows) o.rows.forEach(r => used.add(r)); });
  const means = E.MEANINGS[ct].filter(m => !["class_section", "student_id", "name"].includes(m) || used.has(m)).filter(m => m !== "student_id");
  const fields = s.fields;
  h += `<h3>Field matching (${ct === "student" ? "student" : "staff"} cards)</h3><p class="tb2-hint">Which of this school's own fields goes where. Saved once for the school, used by every design.</p><div class="tb2-map">`;
  for (const m of means) {
    const saved = Object.prototype.hasOwnProperty.call(s.map, m) ? s.map[m] : undefined;
    const auto = E.fieldFor(Object.assign({}, s, { map: {} }), m);
    const v = saved === undefined ? "auto" : saved === "" ? "none" : saved;
    h += `<span>${esc(E.MEAN[m])}${used.has(m) ? " ●" : ""}</span><select data-map="${m}"${dis}><option value="auto" ${v === "auto" ? "selected" : ""}>${auto ? "Automatic: " + esc(auto) : "Not matched"}</option>` +
      fields.map(f => `<option value="${esc(f)}" ${v === f ? "selected" : ""}>${esc(f)}</option>`).join("") + `<option value="none" ${v === "none" ? "selected" : ""}>Not on this school's cards</option></select>`;
  }
  h += `</div><p class="tb2-hint">● = on this design.</p>`;
  h += `<p class="tb2-hint tb2-savewith${brandDirty ? " is-on" : ""}">${brandDirty ? "<b>Not saved yet.</b> " : ""}Changes here are saved for ${esc(s.name || "the school")} when you <b>Save</b> the design. Leaving without saving drops them.</p>`;
  box.innerHTML = h; if (uploading) upState(uploading, "Uploading…");
}
function wireBrand() {
  const box = $("tb2BrandBox");
  box.addEventListener("input", e => {
    if (e.target.id === "tb2C2" || e.target.id === "tb2C3") { preview[e.target.id === "tb2C2" ? "c2" : "c3"] = e.target.value; preview.colorsSet = true; brandChanged(); redrawCardOnly(); markBrandSave(); }
    const CT = { tb2CardName: ["card_name", "name", "school_name"], tb2CardAddr: ["card_addr", "addr", "address"], tb2CardTel: ["card_tel", "tel", "contact"] }[e.target.id];
    if (CT) { const b = brandCache[previewCode]; if (!b) return; const v = e.target.value.replace(/\s+/g, " "); preview.cardText = Object.assign({}, preview.cardText, { [CT[0]]: v.trim() });
      preview[CT[1]] = v.trim() || b[CT[2]] || ""; brandChanged(); redrawCardOnly(); markBrandSave(); }
    const MW = { tb2CardMail: ["card_mail", "mail", MAIL_RE], tb2CardWeb: ["card_web", "web", WEB_RE] }[e.target.id];   // Q1: email / website, used only when they look right
    if (MW) { if (!brandCache[previewCode]) return; const v = e.target.value.trim(), okv = !v || MW[2].test(v); const bad = $(e.target.id + "Bad"); if (bad) bad.hidden = okv; if (!okv) return;
      preview.cardText = Object.assign({}, preview.cardText, { [MW[0]]: v }); preview[MW[1]] = v; brandChanged(); redrawCardOnly(); markBrandSave(); }
    if (e.target.id === "tb2Short") { preview.short = e.target.value.replace(/[^A-Za-z0-9 .&'\-]/g, "").slice(0, 8); brandChanged(); redrawCardOnly(); markBrandSave(); }
  });
  box.addEventListener("change", async e => {
    const t = e.target;
    if (t.dataset && t.dataset.map) { const m = t.dataset.map; if (t.value === "auto") delete preview.map[m]; else preview.map[m] = t.value === "none" ? "" : t.value; delete preview.guessed[m]; brandChanged(); setSamplesKeep(); markBrandSave(); }
    if (t.id === "tb2LogoFile" && t.files[0]) await uploadBrand("logo", t.files[0], $("tb2LogoWhite").checked);
    if (t.id === "tb2SignFile" && t.files[0]) await uploadBrand("sign", t.files[0], true);
  });
  box.addEventListener("click", async e => {
    if (e.target.id === "tb2Suggest") { const c = await logoColours(preview.logo); if (!c.length) return toast("No clear colours found in the logo");
      if (c[0]) preview.c2 = c[0]; if (c[1]) preview.c3 = c[1]; preview.colorsSet = true; brandChanged(); draw(); brandPanel(); }
  });
}
const MAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/, WEB_RE = /^(https?:\/\/)?[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)+(\/[^\s]*)?$/;   // Q1: as the server checks them
function markBrandSave() { const b = $("tb2BrandSave"); if (b && brandCache[previewCode] && brandCache[previewCode].can_edit) b.disabled = false; }
let brandSaving = false;
async function saveBrand() {
  const b = brandCache[previewCode]; if (!b || brandSaving) return;
  const fm = Object.assign({}, b.brand.field_map || {}); fm[kind()] = preview.map;
  brandSaving = true; const code = previewCode, pend = Object.assign({}, brandPend[code] || {});
  const tok = busy("Saving the school's details…");
  const ct3 = preview.cardText || {};
  const body = { action: "saveSchoolBrandV2", school: code, c2: preview.c2, c3: preview.c3, short_name: preview.short, field_map: fm, card_name: ct3.card_name || "", card_addr: ct3.card_addr || "", card_tel: ct3.card_tel || "", card_mail: ct3.card_mail || "", card_web: ct3.card_web || "" };
  if (pend.sign) body.sign = pend.sign;
  let res; try { res = await apiPost(body); if (res && !res.error && !res.auth_error && pend.logo) res = await apiPost({ action: "setSchoolLogoV2", school: code, logo: pend.logo }); } catch (e) { res = { error: NET_ERR }; }
  brandSaving = false; busyDone(tok);
  if (!res || res.error || res.auth_error) return failRetry("The design is saved, but the school's details are not", (res && (res.error || res.message)) || NET_ERR, saveBrand);
  if (pend.logo) b.logo = pend.logo; if (pend.sign) b.brand.sign = pend.sign; delete brandPend[code];
  Object.assign(b.brand, { c2: preview.c2, c3: preview.c3, short_name: preview.short, field_map: JSON.parse(JSON.stringify(fm)), card_name: ct3.card_name || "", card_addr: ct3.card_addr || "", card_tel: ct3.card_tel || "", card_mail: ct3.card_mail || "", card_web: ct3.card_web || "" });
  brandDirty = false; preview.guessed = {}; toast(`School details saved for ${preview.name || "the school"}`, "success"); refreshPreview(); brandPanel(); matchBar();
}
// a picture from this computer -> (white made see-through) -> PNG -> Cloudinary -> saved for the school
async function prepImage(file, removeWhite, maxPx, jpeg) {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("Choose a PNG, JPG or WEBP picture.");
  if (file.size > 10 * 1024 * 1024) throw new Error("The picture is too big (10 MB at most).");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("The picture could not be read.")); i.src = url; });
    const k = Math.min(1, (maxPx || 1600) / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext("2d"); x.drawImage(img, 0, 0, c.width, c.height);
    if (removeWhite) { const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      for (let i = 0; i < p.length; i += 4) { const m = Math.min(p[i], p[i + 1], p[i + 2]); if (m >= 245) p[i + 3] = 0; else if (m > 215) p[i + 3] = Math.round(p[i + 3] * (245 - m) / 30); }
      x.putImageData(d, 0, 0); }
    const blob = await new Promise(r => jpeg && !removeWhite ? c.toBlob(r, "image/jpeg", .92) : c.toBlob(r, "image/png"));
    if (!blob) throw new Error("The picture could not be prepared.");
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
// upload with progress (fetch can't report it)
function xhrUpload(url, fd, onPct) {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest(); x.open("POST", url);
    if (x.upload) x.upload.onprogress = e => { if (e.lengthComputable) onPct(Math.round(e.loaded / e.total * 100)); };
    x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch (e) { d = null; } resolve(d); };
    x.onerror = () => reject(new Error(NET_ERR)); x.ontimeout = () => reject(new Error("The upload took too long. " + NET_ERR));
    x.timeout = 120000; x.send(fd);
  });
}
// what the upload buttons (School panel and Properties) say while a picture goes up
function upState(what, text) {
  document.querySelectorAll(`[data-upbtn="${what}"]`).forEach(l => { const t = l.querySelector(".tb2-uptxt"); if (t) t.textContent = text || t.dataset.idle; l.classList.toggle("is-busy", !!text); const inp = l.querySelector("input"); if (inp) inp.disabled = !!text; });
}
let uploading = "";
async function uploadBrand(what, file, removeWhite) {
  const code = previewCode, b = brandCache[code]; if (!b) return;
  if (uploading) return toast("Please wait: the " + (uploading === "logo" ? "logo" : "signature") + " is still uploading");
  const name = what === "logo" ? "Logo" : "Signature";
  uploading = what; let tok = 0;
  const stage = (t, pct) => { tok = busy(`${name}: ${t}`, pct); upState(what, t + (pct != null ? ` ${pct}%` : "")); setStatus(`${name}: ${t}…`); };
  try {
    stage("Preparing");
    const blob = await prepImage(file, removeWhite);
    const fd = new FormData(); fd.append("file", blob, what + ".png"); fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    fd.append("public_id", `madhur_digitals/brand/${String(code).replace(/[^A-Za-z0-9_-]+/g, "_")}_${what}_${Date.now().toString(36)}`);
    stage("Uploading", 0);
    const d = await xhrUpload(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, fd, pct => stage("Uploading", pct));
    if (!d || !d.secure_url) throw new Error((d && d.error && d.error.message) || "Upload failed. " + NET_ERR);
    brandPend[code] = Object.assign({}, brandPend[code], { [what]: d.secure_url });
    uploading = ""; busyDone(tok); upState(what, "");
    toast(`${name} added. It is saved for the school when you save the design.`, "success");
    brandChanged(); refreshPreview(); measureLogo(d.secure_url); brandPanel(); inspector();
  } catch (err) {
    uploading = ""; busyDone(tok); upState(what, ""); showStatus();
    return failRetry(`${name} not saved`, String(err.message || err), () => uploadBrand(what, file, removeWhite));
  }
  showStatus();
}
// two clear colours from the logo (not white, black or grey, not colour 1)
async function logoColours(url) {
  if (!E.imgOk(url)) return [];
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const c = document.createElement("canvas"); c.width = 64; c.height = 64; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 64, 64);
    const p = x.getImageData(0, 0, 64, 64).data, bins = {};
    for (let i = 0; i < p.length; i += 4) { const r = p[i], g = p[i + 1], bl = p[i + 2]; if (p[i + 3] < 128) continue; const mx = Math.max(r, g, bl), mn = Math.min(r, g, bl);
      if (mn > 225 || mx < 40 || mx - mn < 30) continue; const k = (r >> 4) + "," + (g >> 4) + "," + (bl >> 4); (bins[k] = bins[k] || { n: 0, r: 0, g: 0, b: 0 }); bins[k].n++; bins[k].r += r; bins[k].g += g; bins[k].b += bl; }
    const list = Object.values(bins).sort((a, b) => b.n - a.n).map(q => [q.r / q.n, q.g / q.n, q.b / q.n]);
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), out = [], c1 = E.hex2rgb(preview.c1);
    for (const q of list) { if (dist(q, c1) < 70 || out.some(o => dist(o, q) < 70)) continue; out.push(q); if (out.length === 2) break; }
    return out.map(q => "#" + q.map(v => Math.round(v).toString(16).padStart(2, "0")).join(""));
  } catch (e) { return []; }
}

/* ---------- side panel, layers, samples ---------- */
function fieldsPanel() {
  const used = new Set();
  design.front.concat(design.back).forEach(o => { if (o.bind) used.add(o.bind); if (o.rows) o.rows.forEach(r => used.add(r)); });
  const item = (m, label, note) => { const on = used.has(m);
    return `<button type="button" class="tb2-fld${on ? " is-on" : ""}" data-m="${esc(m)}">${ic(on ? "circle-check" : "plus")}<span>${esc(label)}${note ? `<br><small style="margin:0">${esc(note)}</small>` : ""}</span><small>${on ? "on card" : "add"}</small></button>`; };
  const hasPhoto = design.front.concat(design.back).some(o => o.type === "photo"), hasMark = design.front.concat(design.back).some(o => o.name === "ID mark" || (o.type === "text" && o.bind === idBind()));
  let h = `<button type="button" class="tb2-fld${hasPhoto ? " is-on" : ""}" data-photo="1">${ic(hasPhoto ? "circle-check" : "plus")}<span>Photo<br><small style="margin:0">the student's photo (Photos page)</small></span><small>${hasPhoto ? "on card" : "add"}</small></button>` +
    `<button type="button" class="tb2-fld${hasMark ? " is-on" : ""}" data-idmark="1">${ic(hasMark ? "circle-check" : "plus")}<span>ID mark<br><small style="margin:0">small student ID where it doesn't disturb the design</small></span><small>${hasMark ? "on card" : "add"}</small></button>`;
  if (preview.real) {
    const taken = new Set();
    h += `<p class="tb2-hint">${esc(preview.name)}'s own fields:</p>`;
    for (const f of preview.fields) {
      const m = E.MEANINGS[kind()].find(q => E.fieldFor(preview, q) === f) || "f_" + E.normF(f); taken.add(m);
      if (/^(class|section)$/i.test(f)) continue;
      h += item(m, f, E.MEAN[m] && E.MEAN[m].toLowerCase() !== f.toLowerCase() ? "= " + E.MEAN[m] : "");
    }
    h += `<p class="tb2-hint">Also:</p>` + (kind() === "student" ? item("class_section", "Class-Section", "Class and Section together") + item("student_id", "Student ID", "our ID") : "");
    const left = E.MEANINGS[kind()].filter(m => !taken.has(m) && !["class_section", "student_id", "name"].includes(m));
    if (left.length) h += `<p class="tb2-hint">Not matched for this school (see School details): ${esc(left.map(m => E.MEAN[m]).join(", "))}</p>`;
  } else h += E.MEANINGS[kind()].map(m => item(m, E.MEAN[m])).join("");
  $("tb2Fields").innerHTML = h;
}
function layers() {
  $("tb2Layers").innerHTML = objs().slice().reverse().map(o => `<div class="tb2-lay${selIds.includes(o.id) ? " on" : ""}${o.g ? " in-group" : ""}" data-id="${esc(o.id)}" draggable="true" title="Drag to change the order · double-click the name to rename">${ic("grip-vertical")}${ic(TYPE_ICON[o.type] || "square")}<span class="tb2-layname">${esc(o.name || o.type)}</span>${o.g ? '<small class="tb2-gtag" title="In a group">G</small>' : ""}` +
    `<button type="button" data-up="${esc(o.id)}" title="Bring forward" aria-label="Bring ${esc(o.name || o.type)} forward">${ic("chevron-up")}</button>` +
    (o.bg ? `<span class="tb2-bgtag" title="Part of the background">BG</span>` : "") +
    `<button type="button" data-lock="${esc(o.id)}" class="${o.locked ? "" : "off"}" title="Lock" aria-label="Lock ${esc(o.name || o.type)}" aria-pressed="${!!o.locked}">${ic("lock")}</button>` +
    `<button type="button" data-eye="${esc(o.id)}" class="${o.hidden ? "off" : ""}" title="Show / hide" aria-label="Show or hide ${esc(o.name || o.type)}" aria-pressed="${!o.hidden}">${ic("eye")}</button></div>`).join("");
}
function samplesBar() { setSamples(); }

/* ---------- canvas: zoom like CorelDRAW (mouse wheel / touchpad / pinch, at the pointer); move with Space+drag or the middle button ---------- */
const PX_MM = 96 / 25.4;                       // 100% = the card's real size on screen
const ZMIN = .25 * PX_MM, ZMAX = 16 * PX_MM;   // 25% .. 1600%
let S = 5, fitMode = true, padX = 24, padY = 24, lastRender = null;
function benchSize() { const b = $("tb2Bench"); return { w: b.clientWidth || 600, h: b.clientHeight || 500 }; }
function fitScale() { const { w, h } = benchSize(); const s = Math.min((w - 24) / design.w, (h - 24) / design.h); return Math.max(ZMIN, Math.min(ZMAX, isFinite(s) && s > 0 ? s : 5)); }
function overlays(r, sc, k) {
  let ov = "";
  if (guides) ov += `<rect x="-2" y="-2" width="${sc.w + 4}" height="${sc.h + 4}" fill="none" stroke="#e03131" stroke-width="${1.2 / k}" stroke-dasharray="${4 / k} ${3 / k}"/><rect x="2" y="2" width="${sc.w - 4}" height="${sc.h - 4}" rx="1" fill="none" stroke="#1f6feb" stroke-width="${1 / k}" stroke-dasharray="${3 / k} ${3 / k}"/>`;
  for (const id in r.info) { const i = r.info[id]; if (!i) continue;
    if (i.cut === true) ov += `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="none" stroke="#e03131" stroke-width="${1.2 / k}" stroke-dasharray="${3 / k} ${2 / k}"/>`;
    // blank data: marked here only (never on the printed card), so it gets noticed and filled
    if (i.empty === true) ov += `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="#f59f00" fill-opacity=".10" stroke="#f08c00" stroke-width="${1.1 / k}" stroke-dasharray="${2 / k} ${2 / k}"/>`;
    if (Array.isArray(i.empty)) i.empty.forEach(b => { ov += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#f59f00" fill-opacity=".10" stroke="#f08c00" stroke-width="${1.1 / k}" stroke-dasharray="${2 / k} ${2 / k}"/>`; });
  }
  for (const id of selIds) { const i = r.info[id]; if (!i) continue; const o = byId(id);
    if (!i.path) ov += `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="none" stroke="#1f6feb" stroke-width="${1.6 / k}"/>`;   // I2b: a curve over the whole card shows its own outline instead
    if (selIds.length === 1 && o) ov += gradGuide(o, i, k);
    if (selIds.length === 1 && !i.path && o && !o.locked) {
      const hs = o.type === "rows" ? ["e", "w"] : o.type === "qr" ? ["nw", "ne", "se", "sw"] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
      const at = { nw: [0, 0], n: [.5, 0], ne: [1, 0], e: [1, .5], se: [1, 1], s: [.5, 1], sw: [0, 1], w: [0, .5] };
      hs.forEach(hk => { const [fx, fy] = at[hk]; ov += `<rect data-h="${hk}" x="${i.x + i.w * fx - 4.5 / k}" y="${i.y + i.h * fy - 4.5 / k}" width="${9 / k}" height="${9 / k}" rx="${1.5 / k}" fill="#fff" stroke="#1f6feb" stroke-width="${1.4 / k}"/>`; });
      // rotate handle (T1b.4): the round knob above the box
      if (o.x != null && o.type !== "rows") { const cx = i.x + i.w / 2, ty = i.y - 18 / k; ov += `<line x1="${cx}" y1="${i.y}" x2="${cx}" y2="${ty}" stroke="#1f6feb" stroke-width="${1.2 / k}"/><circle data-h="rot" cx="${cx}" cy="${ty}" r="${5.5 / k}" fill="#fff" stroke="#1f6feb" stroke-width="${1.4 / k}"><title>Rotate (Shift: steps of 15°)</title></circle>`; }
    } }
  // smart guides and distances while moving (T1b.4)
  if (guideState) { const G = guideState, sw = 1 / k, fs = 10 / k;
    G.lines.forEach(l => { ov += l.v ? `<line x1="${l.at}" y1="-4" x2="${l.at}" y2="${sc.h + 4}" stroke="#e8590c" stroke-width="${sw}"/>` : `<line x1="-4" y1="${l.at}" x2="${sc.w + 4}" y2="${l.at}" stroke="#e8590c" stroke-width="${sw}"/>`; });
    G.gaps.forEach(g => { ov += `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="#e8590c" stroke-width="${sw}" stroke-dasharray="${3 / k} ${2 / k}"/>` +
      `<g><rect x="${(g.x1 + g.x2) / 2 - 15 / k}" y="${(g.y1 + g.y2) / 2 - 7 / k}" width="${30 / k}" height="${13 / k}" rx="${3 / k}" fill="#e8590c"/><text x="${(g.x1 + g.x2) / 2}" y="${(g.y1 + g.y2) / 2 + 3.4 / k}" font-size="${fs}" font-family="Arimo" font-weight="700" fill="#fff" text-anchor="middle">${g.d.toFixed(1)}</text></g>`; }); }
  // rubber-band selection box (T1b.4)
  if (marq) { const x = Math.min(marq.x0, marq.x1), y = Math.min(marq.y0, marq.y1); ov += `<rect x="${x}" y="${y}" width="${Math.abs(marq.x1 - marq.x0)}" height="${Math.abs(marq.y1 - marq.y0)}" fill="#1f6feb" fill-opacity=".08" stroke="#1f6feb" stroke-width="${1 / k}" stroke-dasharray="${4 / k} ${3 / k}"/>`; }
  // field badges: which school field a data text shows (selected ones), and anything not matched (always, in orange)
  if (!showNames) for (const o of sc.objs) {
    const i = r.info[o.id]; if (!i || o.hidden) continue;
    let tag = "", warn = false;
    if (o.type === "text" && o.bind && !o.bind.startsWith("brand:") && o.text == null && !["class_section", "student_id"].includes(o.bind)) {
      const f = E.fieldFor(preview, o.bind), off = preview.map && preview.map[o.bind] === "";
      if (!f && !off && preview.real) { tag = "Not matched: " + E.meanLabel(o.bind, preview); warn = true; } else if (selIds.includes(o.id)) tag = "{" + (f || E.meanLabel(o.bind, preview)) + "}";
    } else if (o.type === "rows" && preview.real) {
      const n = o.rows.filter(m => !["class_section", "student_id"].includes(m) && !E.fieldFor(preview, m) && !(preview.map && preview.map[m] === "")).length;
      if (n) { tag = n + " field" + (n > 1 ? "s" : "") + " not matched"; warn = true; } else if (selIds.includes(o.id)) tag = o.rows.length + " fields";
    }
    if (!tag) continue;
    // not matched: an orange outline always; the words only on the selected object (so they never cover the card)
    if (warn) ov += `<rect x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}" fill="none" stroke="#f08c00" stroke-width="${1.4 / k}" stroke-dasharray="${5 / k} ${3 / k}"/>`;
    if (!selIds.includes(o.id)) continue;
    const fs = 10 / k, hgt = 15 / k, wid = (tag.length * 5.6 + 10) / k, y = Math.max(-hgt, i.y - hgt - 1 / k);
    ov += `<g><rect x="${i.x}" y="${y}" width="${wid}" height="${hgt}" rx="${3 / k}" fill="${warn ? "#f08c00" : "#1f6feb"}"/><text x="${i.x + 5 / k}" y="${y + hgt * .72}" font-size="${fs}" font-family="Arimo" font-weight="700" fill="#fff">${esc(tag)}</text></g>`;
  }
  return ov;
}
// sizes and positions only (zoom, scroll, panel open/close): no new card drawing
function layout() {
  if (fitMode) S = fitScale();
  const { w, h } = benchSize(), W = design.w * S, H = design.h * S;
  padX = Math.max(12, (w - W) / 2, fitMode ? 0 : w * .4); padY = Math.max(12, (h - H) / 2, fitMode ? 0 : h * .4);
  // a fitted card never needs scroll bars: none are shown, and the size is rounded down, so the size can't
  // bounce between "with" and "without scroll bar" (the card used to shake on arrival until the first zoom)
  const bench = $("tb2Bench"); bench.classList.toggle("is-fit", fitMode); if (fitMode) { bench.scrollLeft = 0; bench.scrollTop = 0; }
  const stage = $("tb2Stage"); stage.style.width = Math.floor(W + 2 * padX) + "px"; stage.style.height = Math.floor(H + 2 * padY) + "px";
  const brd = $("tb2Board"); brd.style.left = padX + "px"; brd.style.top = padY + "px";
  const svg = $("tb2Card");
  if (svg) { svg.setAttribute("width", W); svg.setAttribute("height", H); svg.style.borderRadius = (2.5 * S) + "px"; if (lastRender) { svg.lastElementChild.innerHTML = overlays(lastRender, scene(), S); markSelected(); } }
  quickBar();
  const cur = $("tb2ZoomCur"); if (cur) cur.textContent = Math.round(S / PX_MM * 100) + "%";
  rulers();
}
function zoomTo(ns, cx, cy) {
  const b = $("tb2Bench"); ns = Math.max(ZMIN, Math.min(ZMAX, ns));
  if (cx == null) { cx = b.clientWidth / 2; cy = b.clientHeight / 2; }
  const mx = (b.scrollLeft + cx - padX) / S, my = (b.scrollTop + cy - padY) / S;   // the mm point under the pointer stays put
  fitMode = false; S = ns; layout();
  b.scrollLeft = mx * S + padX - cx; b.scrollTop = my * S + padY - cy; rulers();
}
function fitCard() { fitMode = true; layout(); const b = $("tb2Bench"); b.scrollLeft = 0; b.scrollTop = 0; rulers(); }
// I2a: a font the page hasn't got yet is loaded; the card is drawn again once it has arrived (text is measured with it)
const fontsAsked = new Set(), fontsBad = new Set();
// I2b: a font that never arrives is listed in the checks (the card would show and print another font)
function ensureFonts() { if (!design || !E.loadFonts) return; const need = E.fontsUsed(design).filter(f => !fontsAsked.has(f)); if (!need.length) return;
  need.forEach(f => fontsAsked.add(f)); E.loadFonts(need).then(n => { const bad = E.fontsFailed ? E.fontsFailed(need) : []; let ch = false;
    need.forEach(f => { const was = fontsBad.has(f); if (bad.includes(f)) fontsBad.add(f); else fontsBad.delete(f); if (was !== fontsBad.has(f)) ch = true; });
    if ((n || ch) && design) draw(); }); }
function draw() {
  ensureFonts();
  const sc = scene(), smp = samples[sIdx] || samples[0];
  const r = E.render(sc, pv(), smp, { k: "ed", edit: true, names: showNames }); lastRender = r; lastInfo = r.info;
  if (fitMode) S = fitScale();
  $("tb2Board").innerHTML = `<svg id="tb2Card" viewBox="0 0 ${sc.w} ${sc.h}" width="${sc.w * S}" height="${sc.h * S}" style="background:#fff" role="img" aria-label="Card, ${side} side"><g>${r.svg}</g><g class="tb2-ov">${overlays(r, sc, S)}</g></svg>`;
  markLocked(); layout(); panels(); layers(); fieldsPanel(); inspector(); checks(); matchBar(); colorsPanel(); quickBar(); bgButton(); footFont();
}
function markLocked() { const svg = $("tb2Card"); if (!svg) return; objs().forEach(o => { if (!o.locked) return; svg.querySelectorAll(`[data-id="${o.id}"]`).forEach(g => g.classList.add("is-locked")); }); markSelected(); }
// I2b: a copy of the selected object drawn as a tint + moving dashed outline along its own shape (a background wave shows as the wave, not the whole card)
function markSelected() { const svg = $("tb2Card"); if (!svg || !svg.firstElementChild || !svg.lastElementChild) return; svg.querySelectorAll(".tb2-selcopy").forEach(x => x.remove());
  if (!selIds.length || selIds.length > 20) return; const card = svg.firstElementChild; let h = "";
  selIds.forEach(id => card.querySelectorAll(`[data-id="${String(id).replace(/["\\]/g, "")}"]`).forEach(el => { let m = el.outerHTML, p = el.parentElement;
    while (p && p !== card) { const t = p.getAttribute && p.getAttribute("transform"); if (t) m = `<g transform="${t}">${m}</g>`; p = p.parentElement; }
    h += m; }));
  if (h) svg.lastElementChild.insertAdjacentHTML("afterbegin", `<g class="tb2-selcopy" pointer-events="none" aria-hidden="true"><g class="tint">${h}</g><g class="line">${h}</g></g>`); }
// the direction and colours of a selected gradient, drawn over its box (where each colour sits)
function gradGuide(o, i, k) { const g = typeof o.fill === "string" && gparse(o.fill); if (!g || !i || i.path) return ""; let h = "";
  const dot = (x, y, c) => `<circle cx="${x}" cy="${y}" r="${4 / k}" fill="${esc(E.col(c, pv()))}" stroke="#fff" stroke-width="${1.6 / k}"/><circle cx="${x}" cy="${y}" r="${5 / k}" fill="none" stroke="#1f6feb" stroke-width="${1 / k}"/>`;
  if (g.type === "lin") { const r = g.angle * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r), cx = i.x + i.w / 2, cy = i.y + i.h / 2;
    const P = t => [cx + (t - .5) * dx * i.w, cy + (t - .5) * dy * i.h]; const [ax, ay] = P(0), [bx, by] = P(1);
    h += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#1f6feb" stroke-width="${1.2 / k}" stroke-dasharray="${3 / k} ${2 / k}"/>` + g.stops.map(t => { const [x, y] = P(t.p / 100); return dot(x, y, t.c); }).join(""); }
  else { const cx = i.x + i.w * g.cx, cy = i.y + i.h * g.cy; h += `<ellipse cx="${cx}" cy="${cy}" rx="${i.w * g.r}" ry="${i.h * g.r}" fill="none" stroke="#1f6feb" stroke-width="${1.2 / k}" stroke-dasharray="${3 / k} ${2 / k}"/>` +
    g.stops.map(t => dot(cx + i.w * g.r * t.p / 100, cy, t.c)).join(""); }
  return `<g class="tb2-gguide" pointer-events="none">${h}</g>`; }
function redrawCardOnly() { const r = E.render(scene(), pv(), samples[sIdx] || samples[0], { k: "ed", edit: true, names: showNames }); lastRender = r; lastInfo = r.info; const svg = $("tb2Card"); if (svg) { svg.firstElementChild.innerHTML = r.svg; svg.lastElementChild.innerHTML = overlays(r, scene(), S); markLocked(); } checks(); layers(); fieldsPanel(); matchBar(); }
function rulers() {
  const b = $("tb2Bench"), top = $("tb2RulTop"), left = $("tb2RulLeft"); if (!b || !top) return;
  const W = top.clientWidth || b.clientWidth, H = left.clientHeight || b.clientHeight;
  const x0 = padX - b.scrollLeft, y0 = padY - b.scrollTop;            // where 0 mm is, in ruler pixels
  const label = [1, 2, 5, 10, 20, 50, 100].find(v => v * S >= 36) || 100;
  const minor = [.1, .2, .5, 1, 2, 5, 10, 20].find(v => v * S >= 5 && Math.abs(label / v - Math.round(label / v)) < 1e-6) || label;
  const ticks = (len, o0, horiz) => { let t = ""; const a = Math.floor(-o0 / S / minor), z = Math.ceil((len - o0) / S / minor);
    for (let n = a; n <= z; n++) { const mm = +(n * minor).toFixed(3), p = (o0 + mm * S).toFixed(1); const big = Math.abs(mm / label - Math.round(mm / label)) < 1e-6, mid = Math.abs(mm / (label / 2) - Math.round(mm / (label / 2))) < 1e-6;
      const l = big ? 12 : mid ? 7 : 4;
      t += horiz ? `<line x1="${p}" y1="${20 - l}" x2="${p}" y2="20" stroke="currentColor"/>` + (big ? `<text x="${+p + 2}" y="9" font-size="9" fill="currentColor">${mm}</text>` : "")
                 : `<line y1="${p}" x1="${20 - l}" y2="${p}" x2="20" stroke="currentColor"/>` + (big ? `<text x="2" y="${+p - 2}" font-size="9" fill="currentColor">${mm}</text>` : ""); }
    return t; };
  top.innerHTML = `<svg width="${W}" height="20">${ticks(W, x0, true)}</svg>`;
  left.innerHTML = `<svg width="20" height="${H}">${ticks(H, y0, false)}</svg>`;
}

/* ---------- panels: Data fields / Layers on the left, Properties on the right; they open and close ---------- */
let sidePanel = "", inspClosed = false;
function panels() {
  const ws = $("tb2Ws"), was = ws.className;
  ws.classList.toggle("has-side", !!sidePanel);
  ws.classList.toggle("has-insp", selIds.length > 0 && !inspClosed);
  const was2 = $("tb2BrandBox").hidden;
  $("tb2FieldsBox").hidden = sidePanel !== "fields"; $("tb2LayersBox").hidden = sidePanel !== "layers"; $("tb2BrandBox").hidden = sidePanel !== "brand"; $("tb2ColorsBox").hidden = sidePanel !== "colors"; $("tb2AddBox").hidden = sidePanel !== "add";
  $("tb2SideTitle").textContent = sidePanel === "layers" ? "Layers" : sidePanel === "brand" ? "School details for cards" : sidePanel === "colors" ? "Design colours" : sidePanel === "add" ? "Shapes, backgrounds and pictures" : "Data fields";
  if (sidePanel === "add") addPanel();
  if (sidePanel === "colors") colorsPanel();
  if (sidePanel === "brand" && was2) brandPanel();
  document.querySelectorAll("[data-panel]").forEach(b => b.setAttribute("aria-pressed", b.dataset.panel === sidePanel));
  $("tb2InspBtn").setAttribute("aria-pressed", !inspClosed);
  if (ws.className !== was) layout();
}

/* ---------- inspector ---------- */
const F = (lbl, key, o, type = "number", step = .1) => `<label class="tb2-lab">${lbl}<input type="${type}" ${type === "text" ? 'maxlength="300"' : `step="${step}"`} data-k="${key}" value="${esc(o[key] ?? "")}"></label>`;
function colName(v) { if (/^(lin|rad):/.test(v)) return "Gradient from school colours"; if (v.startsWith("pat:")) return "Pattern"; if (v.startsWith("@mix:")) return "Blend of school colours"; const m = /^@c(\d)([+-]\d+)?(!)?$/.exec(v); if (m) return `School colour ${m[1]}${m[2] ? (+m[2] > 0 ? " lighter" : " darker") : ""}${m[3] ? " (kept readable)" : ""}`; return "Fixed colour"; }
/* ---------- colours (T1b.2): one picker for every colour on the card ---------- */
const BASIC = ["#000000", "#111111", "#444444", "#777777", "#bbbbbb", "#ffffff", "#c92a2a", "#e8590c", "#f59f00", "#fcc419", "#2f9e44", "#0b7285", "#1971c2", "#1b2a6b", "#5f3dc4", "#a61e4d", "#8d5524", "#f4e3c1"];
const isGrad = v => /^(lin|rad|mlin|mrad|pat):/.test(String(v || ""));
const isHex = v => /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(v || ""));
function cssCol(v) { v = String(v || ""); if (!v) return "transparent";
  if (v.startsWith("lin:")) { const [, a, c1, c2] = v.split(":"); return `linear-gradient(${(+a + 90)}deg, ${E.col(c1, pv())}, ${E.col(c2, pv())})`; }
  if (v.startsWith("rad:")) { const [, c1, c2] = v.split(":"); return `radial-gradient(${E.col(c1, pv())}, ${E.col(c2, pv())})`; }
  if (v.startsWith("mlin:") || v.startsWith("mrad:")) { const g = gparse(v), st = g.stops.map(t => `${E.col(t.c, pv())} ${t.p}%`).join(", ");   // I2a
    return g.type === "lin" ? `linear-gradient(${g.angle + 90}deg, ${st})` : `radial-gradient(${st})`; }
  if (v.startsWith("pat:")) return E.col(v.split(":")[2], pv());
  return E.col(v, pv()) || "#000"; }
function colLabel(v) { if (!v) return "None"; if (isHex(v)) return v.length === 9 ? `${v.slice(0, 7).toUpperCase()} · ${Math.round(parseInt(v.slice(7), 16) / 2.55)}%` : v.toUpperCase(); return colName(v); }
function colorF(lbl, key, o) { const v = o[key] || "";
  return `<div class="tb2-lab">${lbl}<button type="button" class="tb2-cbtn" data-cp="${key}" title="Change ${esc(lbl.toLowerCase())}"><span class="tb2-sw" style="background:${esc(cssCol(v))}"></span><span class="tb2-cname">${esc(colLabel(v))}</span></button></div>`; }
function recentCols() { try { return JSON.parse(localStorage.getItem("tb2_recent") || "[]").filter(c => typeof c === "string" && c.length < 60).slice(0, 12); } catch (e) { return []; } }
function addRecent(v) { if (!v || isGrad(v)) return; try { localStorage.setItem("tb2_recent", JSON.stringify([v].concat(recentCols().filter(c => c !== v)).slice(0, 12))); } catch (e) { /* ignore */ } }
// every solid colour used in the design (gradient stops and pattern colours too), most used first
function designColours() {
  const n = {};
  design.front.concat(design.back).forEach(o => E.COLOR_KEYS.forEach(k => { const v = o[k]; if (!v || typeof v !== "string") return;
    colourTokens(v).forEach(t => { n[t] = (n[t] || 0) + 1; }); }));
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([v, c]) => ({ v, c }));
}
function colourTokens(v) { if (v.startsWith("mlin:") || v.startsWith("mrad:")) return gparse(v).stops.map(t => t.c); if (v.startsWith("lin:")) { const p = v.split(":"); return [p[2], p[3]]; } if (v.startsWith("rad:")) { const p = v.split(":"); return [p[1], p[2]]; } if (v.startsWith("pat:")) return [v.split(":")[2]]; return [v]; }
function swapColour(v, from, to) {
  if (v === from) return to; if (isGrad(to)) return v;
  if (v.startsWith("lin:")) { const p = v.split(":"); if (p[2] === from) p[2] = to; if (p[3] === from) p[3] = to; return p.join(":"); }
  if (v.startsWith("mlin:") || v.startsWith("mrad:")) { if (/^@mix/.test(to)) return v; const g = gparse(v); g.stops.forEach(t => { if (t.c === from) t.c = to; }); return gbuild(g); }   // I2a
  if (v.startsWith("rad:")) { const p = v.split(":"); if (p[1] === from) p[1] = to; if (p[2] === from) p[2] = to; return p.join(":"); }
  if (v.startsWith("pat:")) { const p = v.split(":"); if (p[2] === from) p[2] = to; return p.join(":"); }
  return v; }
// change one colour everywhere (both sides), as one undo step; refused if the result would not be a valid design
function replaceColour(from, to) {
  const before = JSON.stringify(design); let n = 0;
  design.front.concat(design.back).forEach(o => E.COLOR_KEYS.forEach(k => { if (typeof o[k] !== "string") return; const nv = swapColour(o[k], from, to); if (nv !== o[k]) { o[k] = nv; n++; } }));
  if (!n) return 0;
  if (E.validate(design)) { design = JSON.parse(before); toast("That colour can't be used there", "error"); return 0; }
  hist.push(before); fut = []; markDirty(); addRecent(to); draw(); return n;
}
let cpState = null;
function closeCp() { const c = $("tb2Cp"); if (c) c.hidden = true; cpState = null; }
// opens the picker next to `anchor`; onPick(value, live) is called for every change (live = still dragging the colour wheel)
function openCp(anchor, current, onPick, title) {
  const box = $("tb2Cp"); cpState = { onPick, current: current || "" };
  const sw = (v, lbl) => `<button type="button" class="tb2-swb${v === cpState.current ? " on" : ""}" data-col="${esc(v)}" title="${esc(lbl || colLabel(v))}" aria-label="${esc(lbl || colLabel(v))}" style="background:${esc(cssCol(v))}"></button>`;
  const school = [1, 2, 3].map(i => `<div class="tb2-cprow"><span class="tb2-cplab">School ${i}</span>${["+50", "+25", "", "-25", "-50"].map(m => sw(`@c${i}${m}`, `School colour ${i}${m ? (m[0] === "+" ? " lighter" : " darker") : ""}`)).join("")}</div>`).join("");
  const used = designColours().slice(0, 18), rec = recentCols();
  const hex = isHex(cpState.current) ? cpState.current.slice(0, 7) : (E.col(cpState.current, pv()) || "#000000").slice(0, 7);
  const alpha = isHex(cpState.current) && cpState.current.length === 9 ? Math.round(parseInt(cpState.current.slice(7), 16) / 2.55) : 100;
  box.innerHTML = `<div class="tb2-cphead"><b>${esc(title || "Colour")}</b><button type="button" class="tb2-x" data-cpclose aria-label="Close">${ic("x")}</button></div>` +
    `<p class="tb2-cpsec">School colours <small>(change with each school)</small></p>${school}` +
    (used.length ? `<p class="tb2-cpsec">In this design</p><div class="tb2-cpgrid">${used.map(u => sw(u.v)).join("")}</div>` : "") +
    (rec.length ? `<p class="tb2-cpsec">Recent</p><div class="tb2-cpgrid">${rec.map(v => sw(v)).join("")}</div>` : "") +
    `<p class="tb2-cpsec">Basic</p><div class="tb2-cpgrid">${BASIC.map(v => sw(v)).join("")}</div>` +
    `<p class="tb2-cpsec">Any colour</p><div class="tb2-cpany"><input type="color" id="tb2CpWheel" value="${esc(/^#[0-9a-f]{6}$/i.test(hex) ? hex : "#000000")}" aria-label="Colour wheel"><input type="text" id="tb2CpHex" value="${esc(hex.toUpperCase())}" maxlength="7" aria-label="Colour code" spellcheck="false">` +
    (window.EyeDropper ? `<button type="button" class="tb2-tb" id="tb2CpDrop" title="Pick a colour from the screen" aria-label="Pick a colour from the screen">${ic("color-picker")}</button>` : "") + `</div>` +
    `<label class="tb2-cpalpha">Transparency <input type="range" id="tb2CpAlpha" min="10" max="100" step="5" value="${alpha}" ${isHex(cpState.current) ? "" : "disabled"} aria-label="Opacity"><span id="tb2CpAlphaV">${alpha}%</span></label>` +
    (isHex(cpState.current) ? "" : `<p class="tb2-hint" style="margin:2px 0 0">Transparency works on fixed colours (Basic, Recent or Any colour).</p>`);
  box.hidden = false;
  // place it next to the button, inside the window
  const r = anchor ? anchor.getBoundingClientRect() : { left: innerWidth / 2 - 140, right: innerWidth / 2, top: 120, bottom: 120 };
  const W = box.offsetWidth || 280, H = box.offsetHeight || 420;
  let left = r.left - W - 8; if (left < 8) left = Math.min(innerWidth - W - 8, r.right + 8); if (left < 8) left = 8;
  let top = Math.min(Math.max(8, r.top - 40), innerHeight - H - 8); if (top < 8) top = 8;
  box.style.left = left + "px"; box.style.top = top + "px";
  const pick = (v, live) => { if (!cpState) return; cpState.current = v; cpState.onPick(v, live); if (!live) { addRecent(v); box.querySelectorAll(".tb2-swb").forEach(b => b.classList.toggle("on", b.dataset.col === v)); } };
  const withAlpha = h => { const a = +$("tb2CpAlpha").value; return a >= 100 ? h.toLowerCase() : h.toLowerCase() + Math.round(a / 100 * 255).toString(16).padStart(2, "0"); };
  box.onclick = e => { if (e.target.closest("[data-cpclose]")) return closeCp(); const b = e.target.closest("[data-col]"); if (b) { pick(b.dataset.col); syncAlpha(); } };
  const syncAlpha = () => { const a = $("tb2CpAlpha"); if (a) a.disabled = !isHex(cpState && cpState.current); };
  $("tb2CpWheel").oninput = e => { $("tb2CpHex").value = e.target.value.toUpperCase(); pick(withAlpha(e.target.value), true); syncAlpha(); };
  $("tb2CpWheel").onchange = e => pick(withAlpha(e.target.value));
  $("tb2CpHex").oninput = e => { let t = e.target.value.trim(); if (t && t[0] !== "#") t = "#" + t; if (/^#[0-9a-f]{6}$/i.test(t)) { $("tb2CpWheel").value = t.toLowerCase(); pick(withAlpha(t)); syncAlpha(); } };
  $("tb2CpAlpha").oninput = e => { $("tb2CpAlphaV").textContent = e.target.value + "%"; if (isHex(cpState.current)) pick(withAlpha(cpState.current.slice(0, 7)), true); };
  $("tb2CpAlpha").onchange = () => { if (isHex(cpState.current)) pick(withAlpha(cpState.current.slice(0, 7))); };
  if ($("tb2CpDrop")) $("tb2CpDrop").onclick = async () => { try { const r2 = await new window.EyeDropper().open(); if (r2 && /^#[0-9a-f]{6}$/i.test(r2.sRGBHex)) { $("tb2CpWheel").value = r2.sRGBHex; $("tb2CpHex").value = r2.sRGBHex.toUpperCase(); pick(withAlpha(r2.sRGBHex)); syncAlpha(); } } catch (err) { /* cancelled */ } };
}
// main colour of an object (for several selected, and copy style between different kinds)
const MAIN_COL = { sign: "color", shape: "fill", text: "color", rows: "valueColor", photo: "ringColor", line: "color", icon: "color", rect: "fill", ellipse: "fill", path: "fill", burst: "fill", splash: "fill", rays: "fill" };
// applies a picked colour to the selected objects (several selected: their main colour); one undo per pick, live changes merge
let cpSnapped = false;
function applyColour(key, v, live) {
  const list = selIds.map(byId).filter(Boolean); if (!list.length) return;
  if (!cpSnapped) { snap(); cpSnapped = true; } else markDirty();
  list.forEach(o => { const k = key === "@main" ? MAIN_COL[o.type] : key; if (k) o[k] = v; });
  if (E.validate(design)) { $("tb2Undo").click(); toast("That colour can't be used there", "error"); cpSnapped = false; return; }
  if (live) redrawCardOnly(); else { cpSnapped = false; draw(); }
}
/* ---------- card colours (T1b.3): the school's colours, or the design's own (themes, from the logo, Try colours) ---------- */
function toHex6(v) { let h = String(E.col(v, pv()) || "#000000"); if (/^#[0-9a-f]{3}$/i.test(h)) h = "#" + h.slice(1).split("").map(c => c + c).join(""); return /^#[0-9a-f]{6}/i.test(h) ? h.slice(0, 7).toLowerCase() : "#000000"; }
function setPalette(p, msg) { const before = JSON.stringify(design.palette || null), after = JSON.stringify(p || null); if (before === after) return;
  snap(); if (p) design.palette = { c1: p.c1, c2: p.c2, c3: p.c3 }; else delete design.palette;
  if (E.validate(design)) { $("tb2Undo").click(); return toast("Those colours can't be used", "error"); } draw(); if (msg) toast(msg); }
const themePal = t => ({ c1: t[1], c2: t[2], c3: t[3] });
let tryOffset = 0;
function showTry() {
  const smp = samples[sIdx] || samples[0], d0 = { w: design.w, h: design.h, objs: design.front };
  const list = [["The school's own colours", null]].concat(Array.from({ length: 6 }, (_, i) => { const t = E.THEMES[(tryOffset + i) % E.THEMES.length]; return [t[0], themePal(t)]; }));
  $("tb2TryGal").innerHTML = list.map(([name, p], i) => `<button type="button" class="tb2-tile${JSON.stringify(p) === JSON.stringify(design.palette || null) ? " is-on" : ""}" data-try="${i}"><span class="tb2-thumb">${E.cardSVG(d0, pvFor(p ? { palette: p } : null), smp, 130, "try" + i + "_" + tryOffset)}</span><b>${esc(name)}</b></button>`).join("");
  $("tb2TryGal").onclick = e => { const b = e.target.closest("[data-try]"); if (!b) return; const [name, p] = list[+b.dataset.try]; closeDlg("tb2TryDlg"); setPalette(p, p ? `Colours: ${name}` : "Back to the school's own colours"); };
  $("tb2TryMore").onclick = () => { tryOffset = (tryOffset + 6) % E.THEMES.length; showTry(); };
  openDlg("tb2TryDlg");
}
function colorsPanel() {
  const box = $("tb2ColorsBox"); if (!box || sidePanel !== "colors") return;
  const list = designColours(), own = !!design.palette, P = pv();
  let h = `<h3 class="tb2-h3">Card colours</h3><div class="tb2-seg">${[["school", "School colours"], ["own", "Own colours"]].map(([v, l]) => `<button type="button" data-pal="${v}" aria-pressed="${(v === "own") === own}">${l}</button>`).join("")}</div>` +
    `<p class="tb2-hint">${own ? "This design keeps these 3 colours for every school." : "Colours 1-3 come from each school, so the design fits every school."}</p>` +
    `<div class="tb2-palrow">${["c1", "c2", "c3"].map((k, i) => `<button type="button" class="tb2-palc" data-palc="${k}" title="Colour ${i + 1}${own ? "" : " (from the school)"}"><span class="tb2-sw" style="background:${esc(P[k])}"></span><small>Colour ${i + 1}</small></button>`).join("")}</div>` +
    `<div class="tb2-row" style="margin:8px 0"><button type="button" class="tb2-btn" id="tb2TryBtn">Try colours…</button>${E.imgOk(preview.logo) ? `<button type="button" class="tb2-btn" id="tb2PalLogo">From the logo</button>` : ""}</div>` +
    `<p class="tb2-cpsec">Colour themes</p><div class="tb2-themes">${E.THEMES.map((t, i) => `<button type="button" class="tb2-theme${own && design.palette.c1 === t[1] && design.palette.c2 === t[2] ? " on" : ""}" data-theme="${i}" title="${esc(t[0])}"><span style="background:${t[1]}"></span><span style="background:${t[2]}"></span><span style="background:${t[3]}"></span><small>${esc(t[0])}</small></button>`).join("")}</div>` +
    `<h3 class="tb2-h3" style="margin-top:12px">Every colour on the card</h3>`;
  box.innerHTML = h + `<p class="tb2-hint">Both sides. Click one to change it everywhere at once.</p>` +
    list.map(u => `<button type="button" class="tb2-colrow" data-dcol="${esc(u.v)}"><span class="tb2-sw" style="background:${esc(cssCol(u.v))}"></span><span><b>${esc(colLabel(u.v))}</b><small>used ${u.c} time${u.c > 1 ? "s" : ""}</small></span></button>`).join("") +
    `<p class="tb2-hint">School colours (School 1, 2, 3) change by themselves for each school. Pick them to keep a design right for every school.</p>`;
}
// the school's logo / signature, right where it is used on the card (saved for the school, shared with all its designs)
/* ---------- Shapes panel (T1b.4): shapes, ready-made backgrounds, patterns, pictures, icons ---------- */
const FORM_NAMES = { triangle: "Triangle", rtri: "Corner triangle", diamond: "Diamond", pentagon: "Pentagon", hexagon: "Hexagon", star: "Star", arrow: "Arrow", chevron: "Chevron", ribbon: "Ribbon",
  banner: "Banner", seal: "Badge", wave: "Wave band", wave2: "Wave stripe", swoosh: "Swoosh", arc: "Arc band", diag: "Diagonal band", corner: "Corner curve", frame: "Frame", tab: "Tab", leaf: "Leaf", plus: "Plus" };
function shapeTiles() {
  const W = design.w;
  const t = [["Rectangle", { type: "rect", x: 10, y: 50, w: 22, h: 10, fill: "@c1", r: 0 }], ["Rounded box", { type: "rect", x: 10, y: 50, w: 22, h: 10, fill: "@c1", r: 2 }],
    ["Pill", { type: "rect", x: 12, y: 50, w: 22, h: 7, fill: "@c1", r: 3.5 }], ["Circle", { type: "ellipse", cx: W / 2, cy: 50, rx: 7, ry: 7, fill: "@c1" }],
    ["Line", { type: "line", x1: 8, y1: 50, x2: W - 8, y2: 50, color: "@c1", sw: .4 }]];
  Object.keys(FORM_NAMES).forEach(k => t.push([FORM_NAMES[k], Object.assign({ type: "shape", form: k, fill: "@c1" },
    ["wave", "wave2", "arc", "diag", "swoosh"].includes(k) ? { x: 0, y: 40, w: W, h: 14 } : k === "frame" ? { x: 2, y: 2, w: W - 4, h: design.h - 4, fill: "@c2" } : ["ribbon", "banner"].includes(k) ? { x: 6, y: 50, w: W - 12, h: 8 } : { x: W / 2 - 7, y: 44, w: 14, h: 14 })]));
  t.push(["Sunburst", { type: "rays", cx: W / 2, cy: 45, r: 12, n: 22, fill: "@c1", op: .5 }], ["Starburst", { type: "burst", cx: W / 2, cy: 45, r: 7, ri: 5.6, n: 22, fill: "@c1" }],
    ["Brush splash", { type: "splash", x: W / 2 - 9, y: 45, w: 18, h: 5, fill: "@c1", seed: 5 }]);
  return t;
}
// ready-made headers; footers are the same turned upside down
function headerPresets() {
  const W = design.w, H = design.h, S = (form, x, y, w, h, fill, more) => Object.assign({ type: "shape", form, x, y, w, h, fill }, more || {}), R = (x, y, w, h, fill, more) => Object.assign({ type: "rect", x, y, w, h, fill, r: 0 }, more || {});
  return [
    ["Wave", [S("wave", 0, 0, W, H * .3, "lin:90:@c1+10:@c1-25"), S("wave2", 0, H * .2, W, H * .1, "@c2")]],
    ["Arc", [S("arc", 0, 0, W, H * .33, "@c2"), S("arc", 0, 0, W, H * .3, "lin:90:@c1+5:@c1-20")]],
    ["Diagonal", [R(0, 0, W, H * .16, "@c1"), S("diag", 0, H * .1, W, H * .12, "@c2")]],
    ["Corners", [S("corner", 0, 0, W * .6, H * .24, "@c1"), S("corner", W * .4, 0, W * .6, H * .24, "@c2", { flipX: true })]],
    ["Geometric", [S("rtri", 0, 0, W * .55, H * .26, "@c1"), S("rtri", W * .45, 0, W * .55, H * .26, "@c2", { flipX: true }), S("triangle", W * .35, 0, W * .3, H * .12, "@c3", { flipY: true })]],
    ["Ribbon", [R(0, 0, W, H * .15, "@c1"), S("ribbon", W * .08, H * .12, W * .84, H * .08, "@c2")]],
    ["Tab", [S("tab", 0, 0, W, H * .26, "lin:90:@c1:@c1-25", { flipY: true })]],
    ["Double wave", [S("wave", 0, 0, W, H * .3, "@c2"), S("wave", 0, 0, W, H * .26, "@c1")]],
    ["Stripes band", [R(0, 0, W, H * .22, "@c1"), R(0, 0, W, H * .22, "pat:stripes:#ffffff:.12"), R(0, H * .22, W, H * .012, "@c2")]],
    ["Swoosh", [R(0, 0, W, H * .17, "@c1"), S("swoosh", 0, H * .09, W, H * .13, "@c2", { flipX: true })]]
  ];
}
function footerOf(list) { const H = design.h; return list.map(o0 => { const o = JSON.parse(JSON.stringify(o0)); o.y = +(H - o.y - o.h).toFixed(3);
  if (o.type === "shape") { if (o.flipY) delete o.flipY; else o.flipY = true; }
  if (typeof o.fill === "string" && (o.fill.startsWith("lin:") || o.fill.startsWith("mlin:"))) { const p = o.fill.split(":"); p[1] = String((360 - +p[1]) % 360); o.fill = p.join(":"); }
  return o; }); }
const PATTERNS = [["dots", "Dots"], ["stripes", "Stripes"], ["lines", "Lines"], ["grid", "Grid"], ["checks", "Checks"], ["waves", "Waves"], ["guilloche", "Security lines"]];
// a small scene around one object, for the tiles
function tileScene(o0) { const o = JSON.parse(JSON.stringify(o0));
  if (o.type === "line") Object.assign(o, { x1: 1, y1: 3, x2: 21, y2: 3, sw: 1 });
  else if (o.type === "ellipse") Object.assign(o, { cx: o.rx + 1, cy: o.ry + 1 });
  else if (o.type === "rays" || o.type === "burst") Object.assign(o, { cx: o.r + 1, cy: o.r + 1 });
  else if (o.x != null) Object.assign(o, { x: 1, y: 1 });
  const w = o.type === "line" ? 22 : o.type === "ellipse" ? 2 * o.rx + 2 : o.type === "rays" || o.type === "burst" ? 2 * o.r + 2 : (o.w || 10) + 2;
  const h = o.type === "line" ? 6 : o.type === "ellipse" ? 2 * o.ry + 2 : o.type === "rays" || o.type === "burst" ? 2 * o.r + 2 : (o.h || 10) + 2;
  return [o, w, h]; }
function miniSvg(objs, w, h, uid) { return E.cardSVG({ w: w || design.w, h: h || design.h, objs: objs.map((o, i) => Object.assign({ id: "m" + i }, o)) }, pv(), samples[sIdx] || samples[0], 60, uid); }
function addPanel() {
  const box = $("tb2AddBox"); if (!box || sidePanel !== "add") return;
  const W = design.w, H = design.h, bgRect = { type: "rect", x: 0, y: 0, w: W, h: H, fill: "#ffffff", r: 0 };
  let h = `<p class="tb2-hint">Click to add. Everything uses the school's colours (or the design's own); change colours in Properties or Colours.</p>`;
  h += `<h3 class="tb2-h3">Shapes</h3><div class="tb2-addgrid">${shapeTiles().map(([n, o], i) => `<button type="button" class="tb2-addt" data-addshape="${i}" title="${esc(n)}">${(() => { const [o2, w2, h2] = tileScene(o.type === "shape" && o.form === "frame" ? Object.assign({}, o, { w: 20, h: 26 }) : o); return miniSvg([o2], w2, h2, "as" + i); })()}<small>${esc(n)}</small></button>`).join("")}</div>`;
  const hp = headerPresets();
  h += `<h3 class="tb2-h3">Ready-made backgrounds</h3><p class="tb2-hint">Added locked at the back, as a group. Right-click → Unlock to change them.</p><div class="tb2-addgrid tb2-addcards">` +
    hp.map(([n, l], i) => `<button type="button" class="tb2-addt" data-addbg="h${i}" title="Header: ${esc(n)}">${miniSvg([bgRect].concat(l), 0, 0, "bh" + i)}<small>Top: ${esc(n)}</small></button>`).join("") +
    hp.map(([n, l], i) => `<button type="button" class="tb2-addt" data-addbg="f${i}" title="Footer: ${esc(n)}">${miniSvg([bgRect].concat(footerOf(l)), 0, 0, "bf" + i)}<small>Bottom: ${esc(n)}</small></button>`).join("") + `</div>`;
  h += `<h3 class="tb2-h3">Patterns and security</h3><div class="tb2-addgrid tb2-addcards">` + PATTERNS.map(([k, n]) => `<button type="button" class="tb2-addt" data-addpat="${k}" title="${esc(n)}">${miniSvg([bgRect, { type: "rect", x: 0, y: 0, w: W, h: H, fill: `pat:${k}:@c1:.35`, r: 0 }], 0, 0, "ap" + k)}<small>${esc(n)}</small></button>`).join("") +
    `<button type="button" class="tb2-addt" data-addspecial="micro" title="A line of tiny repeated school name (hard to copy)">${miniSvg([bgRect, { type: "text", bind: "brand:name", repeat: true, upper: true, x: 2, y: H / 2 - 1, w: W - 4, h: 2, font: "Arimo", size: 1.4, weight: 600, color: "@c1", align: "l" }], 0, 0, "amt")}<small>Micro-text line</small></button>` +
    `<button type="button" class="tb2-addt" data-addspecial="watermark" title="The school's logo, large and faint">${miniSvg([bgRect, { type: "logo", x: W * .2, y: H / 2 - W * .3, w: W * .6, h: W * .6, op: .12 }], 0, 0, "awm")}<small>Logo watermark</small></button></div>`;
  h += `<h3 class="tb2-h3">Pictures</h3><p class="tb2-hint">PNG, JPG or WEBP. For a picture made in CorelDRAW for the whole card, choose "Whole card background" (export it at 300 dpi or more).</p>` +
    `<div class="tb2-seg" style="margin-bottom:6px">${[["pic", "Picture"], ["bg", "Whole card background"]].map(([v, l]) => `<button type="button" data-picas="${v}" aria-pressed="${picAs === v}">${l}</button>`).join("")}</div>` +
    `<label class="tb2-tog"><input type="checkbox" id="tb2PicWhite"> Make white see-through</label>` +
    `<label class="tb2-btn tb2-file" data-upbtn="pic"><span class="tb2-uptxt" data-idle="Upload picture">Upload picture</span><input type="file" accept="image/png,image/jpeg,image/webp" id="tb2PicFile"></label>`;
  const iconKinds = E.ENUMS ? E.ENUMS.kind : ["father_name", "mother_name", "dob", "phone", "address", "transport", "blood_group"];
  h += `<h3 class="tb2-h3">Icons</h3><div class="tb2-addgrid">${iconKinds.map(k => `<button type="button" class="tb2-addt" data-addicon="${k}" title="${esc(E.MEAN[k] || k)}">${miniSvg([{ type: "icon", kind: k, x: 2, y: 2, s: 10, color: "@c1" }], 14, 14, "ai" + k)}<small>${esc(E.MEAN[k] || k)}</small></button>`).join("")}</div>`;
  box.innerHTML = h; if (uploading) upState(uploading, "Uploading…");
}
let picAs = "pic";
// puts new objects in place: backgrounds just above the locked background block, the rest on top
function placeNew(list, opt) {
  opt = opt || {}; const all = objs(); if (all.length + list.length > 400) { toast("400 objects per side at most"); return false; }
  const g = list.length > 1 ? newId("g").slice(0, 40) : "";
  const fresh = list.map((o0, i) => { const o = JSON.parse(JSON.stringify(o0)); o.id = newId(o.type); if (g) o.g = g; if (opt.lock) o.locked = true; if (opt.name) o.name = list.length > 1 ? `${opt.name} ${i + 1}` : opt.name; else if (!o.name) o.name = o.type === "shape" ? FORM_NAMES[o.form] || "Shape" : o.type; return o; });
  const test = JSON.parse(JSON.stringify(design)); const at = opt.back === "bottom" ? 0 : opt.back ? backFloorAll(all) : all.length;
  test[side] = all.slice(0, at).concat(fresh, all.slice(at));
  const err = E.validate(test); if (err) { toast("That can't be added: " + err, "error"); return false; }
  snap(); design[side] = test[side]; selIds = opt.lock ? [] : fresh.map(o => o.id); draw(); return fresh;
}
function backFloorAll(list) { let i = 0; while (i < list.length && list[i].locked) i++; return i; }
async function uploadPicture(file, removeWhite, as, replaceId) {
  if (uploading) return toast("Please wait: a picture is still uploading");
  uploading = "pic"; let tok = 0;
  const stage = (t, pct) => { tok = busy(`Picture: ${t}`, pct); upState("pic", t + (pct != null ? ` ${pct}%` : "")); setStatus(`Picture: ${t}…`); };
  try {
    stage("Preparing");
    const blob = await prepImage(file, removeWhite, as === "bg" ? 2400 : 2000, true);
    const dims = await new Promise(res => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { res([i.naturalWidth || 0, i.naturalHeight || 0]); URL.revokeObjectURL(u); }; i.onerror = () => { res([0, 0]); URL.revokeObjectURL(u); }; i.src = u; });
    const fd = new FormData(); fd.append("file", blob, "picture." + (blob.type === "image/jpeg" ? "jpg" : "png")); fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
    fd.append("public_id", `madhur_digitals/designs/${String(previewCode || "all").replace(/[^A-Za-z0-9_-]+/g, "_")}_${Date.now().toString(36)}`);
    stage("Uploading", 0);
    const d = await xhrUpload(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, fd, pct => stage("Uploading", pct));
    if (!d || !d.secure_url) throw new Error((d && d.error && d.error.message) || "Upload failed. " + NET_ERR);
    if (!E.SRC_RE.test(d.secure_url)) throw new Error("The picture was uploaded to an unexpected place and can't be used.");
    if (dims[0]) picPx[d.secure_url] = dims[0];
    uploading = ""; busyDone(tok); upState("pic", ""); showStatus();
    if (replaceId) { const o = byId(replaceId); if (o) { snap(); o.src = d.secure_url; draw(); toast("Picture replaced ✓", "success"); } return; }
    const W = design.w, H = design.h, ar = dims[0] && dims[1] ? dims[1] / dims[0] : .75;
    if (as === "bg") placeNew([{ type: "image", src: d.secure_url, x: 0, y: 0, w: W, h: H, imgFit: "fill" }], { lock: true, back: "bottom", name: "Background picture" });
    else { const w = Math.min(W - 8, 24), h = Math.min(H - 8, +(w * ar).toFixed(2)); placeNew([{ type: "image", src: d.secure_url, x: +((W - w) / 2).toFixed(2), y: +((H - h) / 2).toFixed(2), w, h, imgFit: "fill" }], { name: "Picture" }); }
    toast("Picture added ✓", "success");
  } catch (err) {
    uploading = ""; busyDone(tok); upState("pic", ""); showStatus();
    return failRetry("Picture not added", String(err.message || err), () => uploadPicture(file, removeWhite, as, replaceId));
  }
}
const picPx = {};
function measurePic(url) { if (!E.imgOk(url) || picPx[url] !== undefined) return; picPx[url] = 0; const i = new Image(); i.onload = () => { picPx[url] = i.naturalWidth || 0; checks(); }; i.onerror = () => { picPx[url] = -1; }; i.src = url; }

/* ---------- look (T1b.3): transparency, shadow, border, gradients ---------- */
const SHK = ["shadowColor", "shadowDist", "shadowAngle", "shadowBlur", "shadowOp"];
const SHADOWS = { soft: { shadowDist: .35, shadowAngle: 60, shadowBlur: .6, shadowOp: .22 }, hard: { shadowDist: .5, shadowAngle: 45, shadowBlur: .05, shadowOp: .45 },
  long: { shadowDist: 1.2, shadowAngle: 45, shadowBlur: .25, shadowOp: .3 }, glow: { shadowColor: "#ffffff", shadowDist: 0, shadowAngle: 0, shadowBlur: .8, shadowOp: .9 } };
function shadowKind(o) { if (!o.shadow) return "none"; if (!SHK.some(k => o[k] != null)) return "medium";
  for (const [k, v] of Object.entries(SHADOWS)) if (SHK.every(q => (o[q] ?? null) === (v[q] ?? null))) return k; return "custom"; }
function setShadow(o, kind) { SHK.forEach(k => delete o[k]); if (kind === "none") { delete o.shadow; return; } o.shadow = 1; if (SHADOWS[kind]) Object.assign(o, SHADOWS[kind]); }
function lookSection(o) {
  const opPct = Math.round((o.op ?? 1) * 100), sk = shadowKind(o);
  let h = `<h2 class="tb2-h3">Look</h2><label class="tb2-cpalpha">Transparency <input type="range" data-k="opPct" min="5" max="100" step="5" value="${opPct}" aria-label="Transparency"><span>${opPct}%</span></label>`;
  h += `<p class="tb2-hint" style="margin-top:8px">Shadow${sk === "custom" ? " (your own settings)" : ""}</p><div class="tb2-seg tb2-wrapseg">${[["none", "None"], ["soft", "Soft"], ["medium", "Medium"], ["hard", "Hard"], ["long", "Long"], ["glow", "Glow"]].map(([v, l]) => `<button type="button" data-shp="${v}" aria-pressed="${sk === v}">${l}</button>`).join("")}</div>`;
  // sliders with a number box beside each (T1b.5)
  const SL = (lbl, k, v, min, max, step) => `<div class="tb2-lab tb2-slide">${lbl}<span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(lbl)}"><input type="number" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}" aria-label="${esc(lbl)} (number)"></span></div>`;
  if (o.shadow) h += `<div style="margin-top:6px">${colorF("Shadow colour", "shadowColor", { shadowColor: o.shadowColor || "#000000" })}${SL("Softness (blur) mm", "shadowBlur", o.shadowBlur ?? .35, 0, 3, .05)}${SL("Distance mm", "shadowDist", o.shadowDist ?? .43, 0, 4, .05)}${SL("Direction °", "shadowAngle", o.shadowAngle ?? 54, 0, 360, 1)}${SL("Strength %", "shadowOpPct", Math.round((o.shadowOp ?? .28) * 100), 0, 100, 1)}</div>`;
  h += `<p class="tb2-hint" style="margin-top:8px">On printed cards</p><div class="tb2-seg">${[["0", "Print it"], ["1", "Don't print (screen and proof only)"]].map(([v, l]) => `<button type="button" data-np="${v}" aria-pressed="${(o.noPrint ? "1" : "0") === v}">${l}</button>`).join("")}</div>`;
  return h;
}
// I2a: the font list in groups, each with the common font it stands in for
function fontOpts(cur) { const seen = new Set(), opt = f => { seen.add(f); return `<option value="${esc(f)}" ${cur === f ? "selected" : ""}>${esc(f)}${E.FONT_LIKE && E.FONT_LIKE[f] ? ` (≈ ${esc(E.FONT_LIKE[f])})` : ""}</option>`; };
  let h = (E.FONT_GROUPS || []).map(([g, fs]) => `<optgroup label="${esc(g)}">${fs.filter(f => E.FONTS.includes(f)).map(opt).join("")}</optgroup>`).join("");
  const rest = E.FONTS.filter(f => !seen.has(f)); if (rest.length) h += rest.map(opt).join(""); return h; }
const FILL_TYPES = ["rect", "path", "ellipse", "burst", "splash", "rays", "shape"], BORDER_TYPES = ["rect", "path", "ellipse", "burst", "splash", "shape"];
// a gradient as { type lin/rad, angle, cx cy r (round), stops [{ c colour, p 0-100 }] }; a and b = first / last colour (I2a: 2-8 colours)
function gparse(v) { v = String(v || ""); let g = null;
  if (v.startsWith("lin:")) { const p = v.split(":"); g = { type: "lin", angle: +p[1] || 0, cx: .5, cy: .5, r: .5, stops: [{ c: p[2], p: 0 }, { c: p[3], p: 100 }] }; }
  else if (v.startsWith("rad:")) { const p = v.split(":"); g = { type: "rad", angle: 90, cx: .5, cy: .5, r: .5, stops: [{ c: p[1], p: 0 }, { c: p[2], p: 100 }] }; }
  else if (v.startsWith("mlin:") || v.startsWith("mrad:")) { const p = v.split(":"), lin = p[0] === "mlin";
    g = { type: lin ? "lin" : "rad", angle: lin ? +p[1] || 0 : 90, cx: lin ? .5 : +p[1], cy: lin ? .5 : +p[2], r: lin ? .5 : +p[3], stops: p.slice(lin ? 2 : 4).map(t => { const [c, q] = t.split("~"); return { c, p: +q }; }) }; }
  if (g) { g.a = g.stops[0].c; g.b = g.stops[g.stops.length - 1].c; } return g; }
const gnum = n => String(+(+n).toFixed(3)).replace(/^0\./, ".");
function gbuild(g) {
  const st = (g.stops || [{ c: g.a, p: 0 }, { c: g.b, p: 100 }]).slice(0, 8), ang = Math.round(((g.angle % 360) + 360) % 360);
  const plain = st.length === 2 && st[0].p === 0 && st[1].p === 100 && (g.type === "lin" || (g.cx === .5 && g.cy === .5 && g.r === .5));
  if (plain || st.some(t => /^@mix/.test(t.c))) return g.type === "rad" ? `rad:${st[0].c}:${st[st.length - 1].c}` : `lin:${ang}:${st[0].c}:${st[st.length - 1].c}`;   // the old 2-colour form
  const ss = st.map(t => `${t.c}~${+(Math.max(0, Math.min(100, +t.p || 0))).toFixed(2)}`).join(":");
  return g.type === "rad" ? `mrad:${gnum(g.cx)}:${gnum(g.cy)}:${gnum(g.r)}:${ss}` : `mlin:${ang}:${ss}`; }
function fillSection(o) {
  const g = gparse(o.fill), pat = String(o.fill || "").startsWith("pat:");
  let h = `<h2 class="tb2-h3">Fill</h2>` + (o.type === "rays" ? "" : `<div class="tb2-seg">${[["solid", "Solid colour"], ["grad", "Gradient"]].map(([v, l]) => `<button type="button" data-fillmode="${v}" aria-pressed="${(v === "grad") === !!g}">${l}</button>`).join("")}</div>`);
  if (g) h += `<div class="tb2-gstops" style="margin-top:6px">${g.stops.map((t, i) => `<div class="tb2-gstop">${colorF(i === 0 ? "From" : i === g.stops.length - 1 ? "To" : "Colour " + (i + 1), "@gs" + i, { ["@gs" + i]: t.c })}` +
      `<label class="tb2-lab">At %<input type="number" min="0" max="100" step="5" data-k="gpos${i}" value="${+(+t.p).toFixed(1)}"></label>${g.stops.length > 2 ? `<button type="button" class="tb2-mini" data-gdel="${i}" title="Remove this colour" aria-label="Remove colour ${i + 1}">×</button>` : ""}</div>`).join("")}` +
      `${g.stops.length < 8 ? `<button type="button" class="tb2-mini" data-gadd="1">+ Add a colour</button>` : ""}</div><div class="tb2-seg" style="margin-top:6px">${[["lin", "Straight"], ["rad", "Round"]].map(([v, l]) => `<button type="button" data-gtype="${v}" aria-pressed="${g.type === v}">${l}</button>`).join("")}</div>${g.type === "lin" ? F("Direction °", "gangle", { gangle: g.angle }, "number", 15) : ""}`;
  else h += `<div class="tb2-g2" style="margin-top:6px">${colorF(pat ? "Pattern colour" : "Colour", pat ? "@pat" : "fill", pat ? { "@pat": String(o.fill).split(":")[2] } : o)}</div>`;
  if (o.type === "rect") h += F("Corner mm", "r", o, "number", .1);
  if (BORDER_TYPES.includes(o.type)) { const bk = !o.stroke || !o.strokeW ? "none" : o.dashed ? "dashed" : "solid";
    h += `<p class="tb2-hint" style="margin-top:8px">Border</p><div class="tb2-seg">${[["none", "None"], ["solid", "Solid"], ["dashed", "Dashed"]].map(([v, l]) => `<button type="button" data-border="${v}" aria-pressed="${bk === v}">${l}</button>`).join("")}</div>`;
    if (bk !== "none") h += `<div class="tb2-g2" style="margin-top:6px">${colorF("Border colour", "stroke", o)}${F("Border mm", "strokeW", o, "number", .05)}</div>`; }
  if (o.type === "path") h += `<p class="tb2-hint">Curves get a Pen tool (nodes and handles) in a later update.</p>`;
  return h;
}
const PHOTO_SHAPES = [["rect", "Square"], ["rounded", "Rounded"], ["circle", "Circle"], ["oval", "Oval"], ["arch", "Arch"], ["hex", "Hexagon"], ["oct", "Octagon"], ["shield", "Shield"], ["seal", "Star badge"], ["scallop", "Scalloped"]];
function propUpload(what) {
  const b = brandCache[previewCode], url = what === "logo" ? preview.logo : preview.signUrl, name = what === "logo" ? "Logo" : "Signature";
  let h = `<h2 class="tb2-h3">${name}</h2><div class="tb2-propup"><span class="tb2-propimg">${E.imgOk(url) ? `<img src="${esc(url)}" alt="">` : `<i>None yet</i>`}</span>`;
  if (!previewCode) h += `<p class="tb2-hint">Use Change school to pick a school and upload its ${name.toLowerCase()}.</p>`;
  else if (!b || !b.can_edit) h += `<p class="tb2-hint">Only school editors and designers can change it.</p>`;
  else h += `<label class="md-btn md-btn--secondary md-btn--sm tb2-upbtn" data-upbtn="${what}"><span class="tb2-uptxt" data-idle="${E.imgOk(url) ? "Change" : "Upload"} ${name.toLowerCase()}">${E.imgOk(url) ? "Change" : "Upload"} ${name.toLowerCase()}</span><input type="file" accept="image/png,image/jpeg,image/webp" data-up="${what}" hidden></label>` +
    `<label class="tb2-chk2"><input type="checkbox" data-upwhite="${what}" ${what === "sign" ? "checked" : ""}> Make white see-through</label>`;
  return h + `</div><p class="tb2-hint">${(brandPend[previewCode] || {})[what] ? `<b>Not saved yet:</b> saved for ${esc(preview.name || "the school")} when you save the design.` : `Saved for ${esc(preview.name || "the school")}; every design of this school uses it.`}</p>`;
}
function inspector() {
  const el = $("tb2Insp");
  if (!selIds.length) { el.innerHTML = ""; return; }
  const head = t => `<div class="tb2-panelhead"><h2 class="tb2-h3">${t}</h2><button type="button" class="tb2-x" id="tb2InspClose" aria-label="Close properties">${ic("x")}</button></div>`;
  if (false) { el.innerHTML = `<h2 class="tb2-h3">Nothing selected</h2><p class="tb2-hint">Click something on the card, or a layer on the left. Shift-click to select several, then align or distribute them. Arrow keys move by 0.5 mm (Shift: 2 mm). Ctrl+Z / Ctrl+Y undo and redo, Ctrl+D duplicates, Delete removes, Ctrl+S saves.</p><h2 class="tb2-h3">Card</h2><p class="tb2-hint">${design.w} × ${design.h} mm · bleed 2 mm (red) · safe zone 2 mm (blue) · corners 2.5 mm</p><p class="tb2-hint">Orange dashed boxes show details that are empty for this student. On the card the space stays blank, so it gets noticed and filled.</p>`; return; }
  if (selIds.length > 1) { const first = selIds.map(byId).find(q => q && MAIN_COL[q.type]); const grp = selIds.map(byId).some(q => q && q.g);
    el.innerHTML = `${head(selIds.length + " selected")}${first ? colorF("Colour of all selected", "@main", { "@main": first[MAIN_COL[first.type]] }) : ""}<p class="tb2-hint">Use the align and distribute buttons above the card. "Align to selection" lines them up with each other; "Align to card" or "safe zone" centres them on the card. Right-click for order, group${grp ? " / ungroup" : ""}, copy and more.</p>`; return; }
  const o = byId(selIds[0]); if (!o) { el.innerHTML = ""; return; } const i = lastInfo[o.id] || {};
  let h = head(esc(o.name || o.type));
  if (o.x != null) h += `<div class="tb2-g2">${F("X mm", "x", o)}${F("Y mm", "y", o)}${F(o.type === "rows" ? "Width mm" : "W mm", "w", o)}${o.type !== "rows" ? F("H mm", "h", o) : ""}${o.type !== "rows" ? F("Rotation °", "rot", { rot: o.rot || 0 }, "number", 15) : ""}${o.type !== "rows" ? F("Slant °", "skewDeg", { skewDeg: o.skew || 0 }, "number", 5) : ""}</div>`;
  if (o.clipD) h += `<p class="tb2-hint">Cut to a shape (it came with an imported design). <button type="button" class="tb2-mini" data-unclip="1">Remove the cut</button></p>`;   // I2a
  if (BG_TYPES.includes(o.type) && !o.bind) h += `<label class="tb2-tog" title="Locked and unlocked together with the Background button below the card"><input type="checkbox" data-k="bgOn" ${bgIds().includes(o.id) ? "checked" : ""}> Part of the background</label>`;   // I2b
  if (o.type === "text") {
    const own = preview.real ? preview.fields.map(f => "f_" + E.normF(f)).filter(m => !E.MEANINGS[kind()].some(q => E.fieldFor(preview, q) && "f_" + E.normF(E.fieldFor(preview, q)) === m)) : [];
    const bindOpts = [["", "Fixed text"], ["brand:name", "School name"], ["brand:addr", "School address"], ["brand:tel", "School phone"], ["brand:session", "Session (automatic)"],
      ...E.MEANINGS[kind()].map(m => [m, E.MEAN[m]]), ...own.map(m => [m, E.meanLabel(m, preview)])];
    if (o.bind && !bindOpts.some(([v]) => v === o.bind)) bindOpts.push([o.bind, E.meanLabel(o.bind, preview)]);
    h += `<h2 class="tb2-h3">Content</h2><label class="tb2-lab">Shows<select data-k="bind">${bindOpts.map(([v, l]) => `<option value="${v}" ${String(o.bind || "") === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    if (!o.bind) h += F("Text", "text", o, "text");
    if (o.showIf) h += `<p class="tb2-hint">Shown only for schools that have ${esc(E.meanLabel(o.showIf, preview))}.</p>`;
    h += `<div class="tb2-g2" style="margin-top:6px">${F("Before the value", "prefix", o, "text")}<label class="tb2-lab">Case<select data-k="upper"><option value="">As typed</option><option value="1" ${o.upper ? "selected" : ""}>UPPERCASE</option></select></label></div>`;
    h += `<h2 class="tb2-h3">Text</h2><div class="tb2-g2"><label class="tb2-lab">Font<select data-k="font">${fontOpts(o.font)}</select></label>${F("Size mm", "size", o)}<label class="tb2-lab">Weight<select data-k="weight">${[400, 500, 600, 700].map(w => `<option ${+o.weight === w ? "selected" : ""}>${w}</option>`).join("")}</select></label>${F("Width %", "stretch", o, "number", 1)}${colorF("Colour", "color", o)}${F("Outline mm", "outline", o, "number", .05)}${o.outline ? colorF("Outline colour", "outlineColor", o) : ""}</div>`;
    h += `<p class="tb2-hint" style="margin-top:8px">Alignment</p><div class="tb2-seg">${[["l", "align-left", "left"], ["c", "align-center", "centre"], ["r", "align-right", "right"]].map(([v, n, l]) => `<button type="button" data-set="align" data-v="${v}" aria-pressed="${o.align === v}" aria-label="Align ${l}">${ic(n)}</button>`).join("")}</div>`;
    h += `<h2 class="tb2-h3">Long text</h2><label class="tb2-tog"><input type="checkbox" data-k="fitOn" ${o.fit ? "checked" : ""}> Shrink long text</label>${o.fit ? F("Smallest %", "fitPct", { fitPct: Math.round(o.fit * 100) }, "number", 5) : ""}${F("Lines", "lines", { lines: o.lines || 1 }, "number", 1)}`;
    if (i.shrunk) h += `<p class="tb2-hint">This sample: shrunk to ${i.shrunk}%.</p>`;
    if (i.cut) h += `<p class="tb2-hint" style="color:var(--md-danger)">This sample doesn't fit even at the smallest size.</p>`;
    if (i.empty) h += `<p class="tb2-hint" style="color:var(--md-warning)">Empty for this student: the space stays blank.</p>`;
    if (o.badge !== undefined || o.bind === "class_section") h += `<label class="tb2-tog"><input type="checkbox" data-k="badgeOn" ${o.badge ? "checked" : ""}> Coloured pill behind</label>${o.badge ? colorF("Pill colour", "badge", o) : ""}`;
  }
  if (o.type === "rows") {
    h += `<h2 class="tb2-h3">Rows</h2>` + o.rows.map((m, ix) => `<div class="tb2-lay"><span>${esc((o.labels && o.labels[m]) || E.meanLabel(m, preview))}</span><button type="button" data-rup="${ix}" aria-label="Move up">${ic("chevron-up")}</button><button type="button" data-rdel="${ix}" aria-label="Remove row">${ic("x")}</button></div>`).join("");
    h += `<h2 class="tb2-h3">Label and value</h2><p class="tb2-hint">Label position</p><div class="tb2-seg" style="flex-wrap:wrap">${[["colon", "Right on :"], ["column", "Column"], ["inline", "Inline"], ["above", "Above"]].map(([v, l]) => `<button type="button" data-set="layout" data-v="${v}" aria-pressed="${o.layout === v}">${l}</button>`).join("")}</div>`;
    h += `<div class="tb2-g2" style="margin-top:6px">${F("Label width mm", "labelW", o)}${F("Size mm", "size", o)}${colorF("Label colour", "labelColor", o)}${colorF("Value colour", "valueColor", o)}${F("Max lines", "lines", o, "number", 1)}<label class="tb2-lab">Font<select data-k="font">${fontOpts(o.font)}</select></label></div>`;
    h += `<label class="tb2-tog"><input type="checkbox" data-k="hang" ${o.hang ? "checked" : ""}> Hanging indent (wrapped lines start under the value)</label><label class="tb2-tog"><input type="checkbox" data-k="upper" ${o.upper ? "checked" : ""}> Values in UPPERCASE</label>`;
    h += `<p class="tb2-hint">Row style</p><div class="tb2-seg">${[["plain", "Plain"], ["icon", "Icon"], ["bar", "Bars"]].map(([v, l]) => `<button type="button" data-set="style" data-v="${v}" aria-pressed="${o.style === v}">${l}</button>`).join("")}</div><label class="tb2-tog"><input type="checkbox" data-k="sepOn" ${o.sep === "dotted" ? "checked" : ""}> Dotted line between rows</label>`;
    h += `<p class="tb2-hint">An empty detail keeps its row (blank space), so it is noticed. Rows never move up by themselves.</p>`;
    if (i.hidden && i.hidden.length) h += `<p class="tb2-hint">Not used for this school (it has no such field): ${esc(i.hidden.join(", "))}</p>`;
    if (i.missing && i.missing.length) h += `<p class="tb2-hint" style="color:var(--md-warning)">Empty for this student, space kept blank: ${esc(i.missing.join(", "))}</p>`;
    if (i.shrunk) h += `<p class="tb2-hint">This sample: rows shrunk to ${i.shrunk}% to fit.</p>`;
  }
  if (o.type === "photo") {
    const smp = samples[sIdx] || samples[0], pf = o.bind && o.bind.startsWith("f_") ? o.bind : "";
    const fl = (preview.fields || []).filter(f => !/^(class|section)$/i.test(f));
    const hasP = lastInfo[o.id] && !lastInfo[o.id].flag;
    h += `<h2 class="tb2-h3">Photo from</h2><label class="tb2-lab"><span class="tb2-sr">Photo from</span><select data-k="photoFrom"><option value="">Student photo (Photos page / Records)</option>${fl.map(f => `<option value="f_${esc(E.normF(f))}" ${pf === "f_" + E.normF(f) ? "selected" : ""}>School field: ${esc(f)}</option>`).join("")}</select></label>` +
      `<p class="tb2-hint">${hasP ? "✓ This student has a photo" : `This student has no photo: the box shows the student ID (${esc((smp && smp.student_id) || "-")})`}</p>` +
      `<p class="tb2-hint" style="margin-top:6px">No photo: student ID in the box on printed cards</p><div class="tb2-seg">${[["print", "Print it"], ["noprint", "Don't print"]].map(([v, l]) => `<button type="button" data-set="emptyId" data-v="${v}" aria-pressed="${(o.emptyId || "print") === v}">${l}</button>`).join("")}</div>`;
    const ringStyle = !o.ring ? "none" : o.ring2 ? "double" : "single";
    h += `<h2 class="tb2-h3">Photo frame shape</h2><div class="tb2-shapes">${PHOTO_SHAPES.map(([v, l]) => `<button type="button" data-set="shape" data-v="${v}" aria-pressed="${(o.shape || "rect") === v}" title="${l}"><svg viewBox="-1 -1 22 26" aria-hidden="true">${E.photoShape(v, 0, 0, 20, 24).replace("/>", ' fill="currentColor"/>')}</svg><span>${l}</span></button>`).join("")}</div>` +
      `<p class="tb2-hint" style="margin-top:8px">Ring</p><div class="tb2-seg">${[["none", "None"], ["single", "Single"], ["double", "Double"]].map(([v, l]) => `<button type="button" data-ring="${v}" aria-pressed="${ringStyle === v}">${l}</button>`).join("")}</div>` +
      (o.ring ? `<div class="tb2-g2" style="margin-top:6px">${F("Ring mm", "ring", o, "number", .1)}${colorF("Ring colour", "ringColor", o)}</div><label class="tb2-tog"><input type="checkbox" data-k="dashed" ${o.dashed ? "checked" : ""}> Dashed ring</label>` : "");
  }
  if (o.type === "line") h += `<h2 class="tb2-h3">Line</h2><div class="tb2-g2">${colorF("Colour", "color", o)}${F("Thickness mm", "sw", o, "number", .05)}</div>`;
  if (o.type === "icon") h += `<h2 class="tb2-h3">Icon</h2><div class="tb2-g2">${colorF("Colour", "color", o)}${F("Size mm", "s", o, "number", .1)}</div>`;
  if (FILL_TYPES.includes(o.type)) h += fillSection(o);
  if (o.type === "logo" || o.type === "sign") h += propUpload(o.type);
  if (o.type === "sign") {   // the word under the signature (T1b.4)
    const dflt = o.label == null, lt = dflt ? "Principal" : o.label;
    h += `<h2 class="tb2-h3">Word under the signature</h2><label class="tb2-lab">Text<input type="text" data-k="label" maxlength="60" value="${esc(lt)}" placeholder="(none)"></label>` +
      `<div class="tb2-chips">${["Principal", "Principal Sign", "Headmaster", "Director", "Authorised Signatory"].map(t => `<button type="button" data-signlab="${esc(t)}">${esc(t)}</button>`).join("")}<button type="button" data-signlab="">None</button></div>` +
      (lt ? `<div class="tb2-g2" style="margin-top:6px">${colorF("Colour", "color", { color: o.color || (dflt ? "#3b2bb5" : "@c1-20") })}${F("Size mm", "size", { size: o.size || (dflt ? 2.5 : 1.6) }, "number", .1)}</div>` +
        `<label class="tb2-lab">Font<select data-k="font">${fontOpts(o.font || (dflt ? "Tinos" : "Arimo"))}</select></label>` +
        `<div class="tb2-row"><label class="tb2-tog"><input type="checkbox" data-k="signBold" ${(o.weight || 700) >= 600 ? "checked" : ""}> Bold</label><label class="tb2-tog"><input type="checkbox" data-k="italic" ${(o.italic != null ? o.italic : dflt) ? "checked" : ""}> Italic</label></div>` : "");
  }
  if (o.type === "shape") h += `<h2 class="tb2-h3">Shape</h2><label class="tb2-lab">Shape<select data-k="form">${Object.entries(FORM_NAMES).map(([k, n]) => `<option value="${k}" ${o.form === k ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>` +
    `<div class="tb2-seg" style="margin-top:6px"><button type="button" data-flip="flipX" aria-pressed="${!!o.flipX}">Flip left-right</button><button type="button" data-flip="flipY" aria-pressed="${!!o.flipY}">Flip up-down</button></div>`;
  if (o.type === "image") { const px = picPx[o.src], dpi = px > 0 ? Math.round(px / (o.w / 25.4)) : 0;
    h += `<h2 class="tb2-h3">Picture</h2><div class="tb2-propup"><span class="tb2-propimg">${E.imgOk(o.src) ? `<img src="${esc(o.src)}" alt="">` : "<i>No picture</i>"}</span>` +
      `<label class="md-btn md-btn--secondary md-btn--sm tb2-upbtn" data-upbtn="pic"><span class="tb2-uptxt" data-idle="Replace picture">Replace picture</span><input type="file" accept="image/png,image/jpeg,image/webp" data-uppic="${esc(o.id)}" hidden></label></div>` +
      (dpi ? `<p class="tb2-hint">${dpi} dpi at this size${dpi < 200 ? " · <b>may print soft</b> (300 dpi or more is best)" : " · prints sharply"}</p>` : "") +
      `<p class="tb2-hint" style="margin-top:8px">Fit</p><div class="tb2-seg">${[["fill", "Fill (crop)"], ["fit", "Whole picture"], ["stretch", "Stretch"]].map(([v, l]) => `<button type="button" data-set="imgFit" data-v="${v}" aria-pressed="${(o.imgFit || "fill") === v}">${l}</button>`).join("")}</div>` +
      `<p class="tb2-hint" style="margin-top:8px">Picture in a shape</p><div class="tb2-shapes">${PHOTO_SHAPES.map(([v, l]) => `<button type="button" data-set="shape" data-v="${v}" aria-pressed="${(o.shape || "rect") === v}" title="${l}"><svg viewBox="-1 -1 22 26" aria-hidden="true">${E.photoShape(v, 0, 0, 20, 24).replace("/>", ' fill="currentColor"/>')}</svg><span>${l}</span></button>`).join("")}</div>`; }
  if (o.type === "text") h += `<label class="tb2-tog"><input type="checkbox" data-k="repeat" ${o.repeat ? "checked" : ""}> Repeat to fill the width (security micro-text line)</label>`;
  if (o.type === "qr") h += qrSection(o, i);   // Q1
  h += lookSection(o);
  h += `<div class="tb2-row" style="margin-top:14px"><button type="button" class="tb2-btn" id="tb2Dup">Duplicate</button><button type="button" class="tb2-btn tb2-btn--danger" id="tb2Del">Delete</button></div>`;
  el.innerHTML = h; if (uploading) upState(uploading, "Uploading…");
}

/* ---------- Q1: what a QR holds ---------- */
const QR_SCHOOL_LINES = [["brand:name", "School name"], ["brand:addr", "School address"], ["brand:tel", "School phone"], ["brand:mail", "School email"], ["brand:web", "School website"], ["brand:session", "Session"]];
const qrHoldName = (h, staff) => ({ school: "School details", student: staff ? "Staff + school details" : "Student + school details", id: staff ? "Employee ID only" : "Student ID only", custom: "Choose the lines" })[h] || h;
function qrPersonLines() {   // this card type's details and the school's own fields: [key, label, blocked]
  const own = preview.real ? (preview.fields || []).map(f => "f_" + E.normF(f)).filter(m => !E.MEANINGS[kind()].some(q => E.fieldFor(preview, q) && "f_" + E.normF(E.fieldFor(preview, q)) === m)) : [];
  return E.MEANINGS[kind()].map(m => [m, E.MEAN[m]]).concat(own.map(m => [m, E.meanLabel(m, preview)])).map(([k, l]) => [k, l, E.QR_BLOCK.test(k) || E.QR_BLOCK.test(E.fieldFor(preview, k) || l)]);
}
const qrSensitive = (k, l) => ["phone", "address", "dob", "father_name", "mother_name", "blood_group"].includes(k) || E.QR_SENSITIVE.test(l);
function qrMeter(q) {
  if (!q) return "";
  if (q.empty) return `<p class="tb2-hint tb2-err">Nothing to put in it for this ${kind() === "staff" ? "person" : "student"}: tick some lines, or fill in the school's details (School panel).</p>`;
  if (q.over) return `<p class="tb2-hint tb2-err">Too much for one QR code: untick some lines.</p>`;
  const st = q.mod >= .33 ? "good size" : q.mod >= .25 ? "<b>small</b>: scan a printed card to be sure" : "<b>too dense to scan</b>: make it bigger or hold fewer lines";
  return `<p class="tb2-hint" id="tb2QrMeter">${q.n} × ${q.n} squares, ${q.mod} mm each · ${st}</p>`;
}
function qrSection(o, i) {
  const q = i.qr || {}, staff = kind() === "staff", auto = E.qrShowsStudent(scene().objs) ? "student" : "school", hold = o.qrHold || "auto";
  let h = `<h2 class="tb2-h3">What the QR holds</h2><label class="tb2-lab"><span class="tb2-sr">What the QR holds</span><select data-k="qrHold">` +
    [["auto", `Automatic: ${qrHoldName(auto, staff).toLowerCase()} (this side ${auto === "student" ? "shows" : "doesn't show"} ${staff ? "staff" : "student"} details)`], ["school", qrHoldName("school")], ["student", qrHoldName("student", staff)], ["id", qrHoldName("id", staff)], ["custom", qrHoldName("custom")]]
      .map(([v, l]) => `<option value="${v}" ${hold === v ? "selected" : ""}>${esc(l)}</option>`).join("") + `</select></label>`;
  if (hold === "custom") {
    const on = new Set(o.qrFields || []), box = (k, l, blocked, person) => `<label class="tb2-tog${blocked ? " is-off" : ""}"><input type="checkbox" data-k="qrf:${esc(k)}" ${on.has(k) && !blocked ? "checked" : ""}${blocked ? " disabled" : ""}> ${esc(l)}${blocked ? " (never in a QR)" : person && qrSensitive(k, l) ? " ⚠" : ""}</label>`;
    h += `<p class="tb2-hint" style="margin-top:6px">School</p>` + QR_SCHOOL_LINES.map(([k, l]) => box(k, l, false, false)).join("") +
      `<p class="tb2-hint" style="margin-top:6px">${staff ? "Staff member" : "Student"}</p>` + qrPersonLines().map(([k, l, b]) => box(k, l, b, true)).join("") +
      `<p class="tb2-hint">⚠ = private: anyone who scans the card can read it. Lines appear in the order you tick them.</p>`;
  }
  h += `<label class="tb2-lab" style="margin-top:6px">Own line (optional)<input type="text" data-k="qrNote" maxlength="120" value="${esc(o.qrNote || "")}" placeholder="If found, please return to the school"></label>`;
  const lines = q.lines || [], priv = lines.filter(l => l.sensitive);
  if (lines.some(l => l.masked) || o.qrFull) h += `<label class="tb2-tog"><input type="checkbox" data-k="qrFull" ${o.qrFull ? "checked" : ""}> Mobile number in full (anyone who scans can read it)</label>`;
  if (priv.length) h += `<p class="tb2-note is-warn">Anyone who scans the card can read: ${esc(priv.map(l => l.label + (l.masked ? " (masked)" : "")).join(", "))}.</p>`;
  h += `<p class="tb2-hint" style="margin-top:6px">In the QR for this ${staff ? "person" : "student"}:</p><pre class="tb2-qrtext" id="tb2QrText">${esc(q.text || "")}</pre>` + qrMeter(q) +
    `<p class="tb2-hint">Every card gets its own QR with its own ${staff ? "person's" : "student's"} details when printed. Empty details are left out.</p>`;
  return h;
}
function qrRefresh(o) { const i = lastInfo[o.id] || {}, q = i.qr || {}, t = $("tb2QrText"); if (t) t.textContent = q.text || ""; const m = $("tb2QrMeter"); if (m) m.outerHTML = qrMeter(q) || ""; }

/* ---------- checks before saving ---------- */
function checks() {
  const L = [], sc = scene();
  E.fontsUsed(design).filter(f => fontsBad.has(f)).forEach(f => L.push(["", "Font didn't load", `${f}: the card shows another font here. Check the internet and reload the page before printing`]));   // I2b
  if (side === "front" && !design.front.concat(design.back).some(o => o.type === "text" && o.bind === idBind() && !o.hidden)) L.push(["", kind() === "staff" ? "No employee ID on this card" : "No student ID on this card", "Add the ID mark: Data → ID mark"]);
  for (const o of sc.objs) { const i = lastInfo[o.id]; if (!i || o.hidden) continue;
    if (o.type === "image") { if (i.lost) L.push([o.id, "Picture lost", `${o.name || "Picture"}: from the imported PDF, not kept (the page was closed before Save). Import again or delete it`]); else if (i.noSrc) L.push([o.id, "No picture", `${o.name || "Picture"}: upload a picture (Properties)`]);
      else { measurePic(o.src); const px = picPx[o.src]; if (px > 0) { const dpi = Math.round(px / (o.w / 25.4)); if (dpi < 200) L.push([o.id, "Picture may print soft", `${o.name || "Picture"}: ${dpi} dpi at this size (300 or more is best)`]); } } }
    if (o.type === "text") { if (i.cut) L.push([o.id, "Text doesn't fit", `${o.name || "Text"}: too long for this student even at ${Math.round((o.fit || 1) * 100)}%`]);
      if (i.size < 1.8 && i.txt) L.push([o.id, "Text too small", `${o.name || "Text"}: ${i.size.toFixed(1)} mm (1.8 mm smallest)`]);
      if (i.empty) L.push([o.id, "Blank on this card", `${o.name || "Text"} is empty for this student (space kept)`]);
      const lacks = E.fontLacks ? E.fontLacks(o.font || "Arimo", (i.txt || "") + (o.bind ? "" : o.text || "")) : []; if (lacks.length) L.push([o.id, "Letters not in the font", `${o.name || "Text"}: ${lacks.join(", ")} letters are drawn by another font. Pick a ${lacks.join(" / ")} font (Hindi / Urdu group)`]); }
    if (o.type === "rows") { if (i.cut && i.cut.length) L.push([o.id, "Row cut off", `${i.cut.join(", ")} needs more lines`]);
      if (i.missing && i.missing.length) L.push([o.id, "Blank on this card", `${i.missing.join(", ")}: empty for this student (space kept)`]);
      if (i.over) L.push([o.id, "Rows too long", "The rows don't fit their space even at the smallest size"]); }
    if (o.type === "qr" && i.qr) { const q = i.qr;   // Q1
      if (q.empty) L.push([o.id, "QR holds no data", `${o.name || "QR code"}: nothing to put in it for this ${kind() === "staff" ? "person" : "student"} (Properties → What the QR holds)`]);
      else if (q.over) L.push([o.id, "Too much for a QR", `${o.name || "QR code"}: untick some lines`]);
      else if (q.mod < .25) L.push([o.id, "QR too dense", `${o.name || "QR code"}: squares ${q.mod} mm, too small to scan reliably. Make it bigger or hold fewer lines`]);
      const priv = (q.lines || []).filter(l => l.sensitive); if (priv.length) L.push([o.id, "QR shows private details", `Anyone who scans can read: ${priv.map(l => l.label + (l.masked ? " (masked)" : "")).join(", ")}`]); }
    if (i.flag) L.push([o.id, i.flag, o.name || o.type]);
    if (!i.path && o.type !== "rect" && !(o.op != null && o.op < .3) && (i.x < 2 || i.y < 2 || i.x + i.w > sc.w - 2 || i.y + i.h > sc.h - 2)) L.push([o.id, "Outside the safe zone", `${o.name || o.type} may be trimmed when cutting`]);
  }
  const t = sc.objs.filter(o => ["text", "rows", "photo", "logo", "qr"].includes(o.type) && !o.hidden && !(o.op != null && o.op < .3));
  for (let a = 0; a < t.length; a++) for (let b = a + 1; b < t.length; b++) { const A = lastInfo[t[a].id], B = lastInfo[t[b].id]; if (!A || !B || A.skipped || B.skipped) continue; if (A.x < B.x + B.w - .3 && B.x < A.x + A.w - .3 && A.y < B.y + B.h - .3 && B.y < A.y + A.h - .3) L.push([t[b].id, "Objects overlap", `${t[a].name || t[a].type} and ${t[b].name || t[b].type}`]); }
  if (preview.real) {
    const has = t => sc.objs.some(o => o.type === t && !o.hidden);
    for (const o of sc.objs.filter(q => q.type === "logo" && !q.hidden && !(q.op != null && q.op < .3))) {
      const px = logoPx[preview.logo], need = Math.round(o.w / 25.4 * 300);
      if (!E.imgOk(preview.logo)) L.push([o.id, "No logo for this school", "Upload it in School details"]);
      else if (px > 0 && px < need) L.push([o.id, "Logo too small to print sharply", `${px} px wide; about ${need} px or more is needed at this size`]);
      else if (px < 0) L.push([o.id, "The logo could not be loaded", "Upload it again in School details"]);
    }
    if (!preview.colorsSet && sc.objs.some(o => JSON.stringify(o).match(/@c[23]|@mix/))) L.push(["", "Colours 2 and 3 not chosen", "Shades of colour 1 are used. Choose them in School details"]);
    if (!preview.session && sc.objs.some(o => o.bind === "brand:session" && !o.hidden)) L.push(["", "No active session", "Set the school's session in Schools"]);
    const unmatched = new Set();
    for (const o of sc.objs) { if (o.hidden) continue; const ms = o.type === "rows" ? o.rows : o.type === "text" && o.bind && !o.bind.startsWith("brand:") ? [o.bind] : [];
      ms.forEach(m => { if (["class_section", "student_id"].includes(m)) return; if (!Object.prototype.hasOwnProperty.call(preview.map, m) && !E.fieldFor(preview, m)) unmatched.add(m); }); }
    if (unmatched.size) L.push(["", "Field not matched", `${[...unmatched].map(m => E.meanLabel(m, preview)).join(", ")}: pick the school's field in School details (or "Not on this school's cards")`]);
    if (has("sign") && !preview.signUrl) { /* the engine already flags a missing signature */ }
  }
  const btn = $("tb2Checks"); btn.textContent = L.length ? `${L.length} check${L.length > 1 ? "s" : ""}` : "All checks pass"; btn.className = "tb2-chk " + (L.length ? "bad" : "ok");
  $("tb2CheckList").innerHTML = L.map(([id, a, b]) => `<li data-id="${esc(id)}"><b>${esc(a)}</b><span>${esc(b)}</span></li>`).join("") || "<li><b>Nothing to fix</b><span>for this sample</span></li>";
}

/* ---------- ID mark (T1b.5): the student ID, small, where it disturbs the design least ---------- */
function idMarkSpot(w, h) {
  const W = design.w, H = design.h, m = 2.5, boxes = objs().filter(o => !o.hidden && lastInfo[o.id] && !lastInfo[o.id].path).map(o => ({ i: lastInfo[o.id], o }))
    .filter(({ i }) => !(i.w >= W - .01 && i.h >= H - .01));
  const cost = (x, y) => boxes.reduce((c, { i, o }) => { const ox = Math.max(0, Math.min(x + w, i.x + i.w) - Math.max(x, i.x)), oy = Math.max(0, Math.min(y + h, i.y + i.h) - Math.max(y, i.y));
    const wt = ["text", "rows", "photo", "logo", "sign", "qr", "image", "icon"].includes(o.type) ? 10 : o.locked ? .4 : 2; return c + ox * oy * wt; }, 0);
  let best = null;
  for (const y of [H - m - h, m, H - m - h - 2.5, m + 2.5]) for (let x = m; x <= W - m - w + .001; x += .5) { const c = cost(x, y) + (y < H / 2 ? .5 : 0); if (!best || c < best.c - 1e-6) best = { c, x, y }; }
  return best || { x: m, y: H - m - h };
}
function addIdMark(silent) {
  const w = Math.min(26, design.w - 6), h = 2.2, p = idMarkSpot(w, h), staff = kind() === "staff";   // L1: "Student ID: 30248" / "Employee ID: EMP-104"
  const o = { id: newId("t"), type: "text", name: "ID mark", bind: staff ? "staff_id" : "student_id", prefix: staff ? "Employee ID: " : "Student ID: ", x: +p.x.toFixed(2), y: +p.y.toFixed(2), w, h, font: "Arimo", size: 1.8, weight: 600, color: "#343a40", outline: .22, outlineColor: "#ffffff", align: "l" };   // thin white edge: readable on light and dark parts
  if (silent) { objs().push(o); return o; }
  snap(); objs().push(o); selIds = [o.id]; draw(); toast("ID mark added. Choose Print it / Don't print in Properties."); return o;
}
/* ---------- quick toolbar above the selection (T1b.4): the few things changed most often ---------- */
function quickBar() {
  const q = $("tb2Quick"); if (!q) return;
  const list = selIds.map(byId).filter(Boolean), one = list.length === 1 ? list[0] : null;
  if (!list.length || list.every(o => o.locked) || document.querySelector(".tb2-inedit") || marq) { q.hidden = true; return; }
  const boxes = list.map(o => lastInfo[o.id]).filter(i => i && isFinite(i.x + i.y + i.w + i.h)); if (!boxes.length) { q.hidden = true; return; }
  const x = Math.min(...boxes.map(i => i.x)), y = Math.min(...boxes.map(i => i.y)), b = Math.max(...boxes.map(i => i.y + i.h));
  const B = (a, label, icon, on) => `<button type="button" data-q="${a}" title="${esc(label)}" aria-label="${esc(label)}"${on != null ? ` aria-pressed="${!!on}"` : ""}>${icon}</button>`;
  let h = "";
  if (one && one.type === "text") {
    h += `<select data-q="font" aria-label="Font" title="Font">${fontOpts(one.font)}</select>` +
      B("smaller", "Smaller", "−") + `<span class="tb2-qsize" title="Size in mm">${(+one.size || 0).toFixed(1)}</span>` + B("bigger", "Bigger", "+") +
      B("bold", "Bold", "<b>B</b>", (one.weight || 400) >= 600) + B("italic", "Italic", "<i>I</i>", !!one.italic) +
      B("al", "Align left", ic("align-left"), one.align === "l") + B("ac", "Align centre", ic("align-center"), one.align === "c") + B("ar", "Align right", ic("align-right"), one.align === "r") + `<span class="tb2-qsep"></span>`;
  }
  const mainKey = one ? MAIN_COL[one.type] : (list.find(o => MAIN_COL[o.type]) ? "@main" : "");
  if (mainKey) { const cur = one ? one[mainKey] : list.find(o => MAIN_COL[o.type])[MAIN_COL[list.find(o => MAIN_COL[o.type]).type]];
    h += `<button type="button" data-q="colour" data-key="${mainKey}" title="Colour" aria-label="Colour"><span class="tb2-sw" style="background:${esc(cssCol(cur || "#000000"))}"></span></button>`; }
  h += B("front", "Bring to front (Ctrl+Alt+])", ic("chevron-up")) + B("back", "Send to back (Ctrl+Alt+[)", ic("chevron-down")) + B("dup", "Duplicate (Ctrl+D)", ic("copy")) +
    (list.length > 1 ? B(list.some(o => o.g) ? "ungroup" : "group", list.some(o => o.g) ? "Ungroup" : "Group (Ctrl+G)", list.some(o => o.g) ? "Ungroup" : "Group") : "") +
    B("lock", "Lock", ic("lock")) + B("del", "Delete", ic("trash")) + B("props", "More settings (Properties)", ic("dots"));
  q.innerHTML = h; q.hidden = false;
  const W = q.offsetWidth || 300, room = one && one.type !== "rows" ? 60 : 44;
  let top = padY + y * S - room - 2; if (top < 4) top = padY + b * S + 12;
  q.style.top = top + "px"; q.style.left = Math.max(4, Math.min(padX + x * S, padX * 2 + design.w * S - W - 4)) + "px";
}
function quickAct(a, el) {
  const list = selIds.map(byId).filter(Boolean), one = list[0]; if (!list.length) return;
  if (a === "colour") { const key = el.dataset.key; cpSnapped = false; return openCp(el, key === "@main" ? one[MAIN_COL[one.type]] : one[key], (v, live) => applyColour(key, v, live), "Colour"); }
  if (a === "front" || a === "back") return order(a);
  if (a === "dup") return dup(); if (a === "del") return del(); if (a === "lock") return lockToggle(); if (a === "group") return group(); if (a === "ungroup") return ungroup();
  if (a === "props") { inspClosed = false; panels(); return; }
  if (one.type !== "text") return;
  snap();
  if (a === "smaller" || a === "bigger") one.size = Math.max(.8, Math.min(30, +((+one.size || 3) + (a === "bigger" ? .2 : -.2)).toFixed(1)));
  else if (a === "bold") one.weight = (one.weight || 400) >= 600 ? 400 : 700;
  else if (a === "italic") { if (one.italic) delete one.italic; else one.italic = true; }
  else if (a === "al" || a === "ac" || a === "ar") one.align = a.slice(1);
  draw();
}
/* ---------- moving help (T1b.4): smart guides with distances, rubber-band box ---------- */
let guideState = null, marq = null;
function toMm(e) { const svg = $("tb2Card"); if (!svg) return { x: 0, y: 0 }; const r = svg.getBoundingClientRect(); return { x: (e.clientX - r.left) / S, y: (e.clientY - r.top) / S }; }
function redrawOverlays() { const svg = $("tb2Card"); if (svg && lastRender) { svg.lastElementChild.innerHTML = overlays(lastRender, scene(), S); markSelected(); } }
// snaps the moving selection to the card (edges, centre, safe line) and to other objects (edges, centres); returns the extra move
function smartSnap(dr, dx, dy) {
  const boxes = dr.list.map(({ q, x, y }) => { const i = lastInfo[q.id]; return i ? { x: x + dx + (i.x - q.x), y: y + dy + (i.y - q.y), w: i.w, h: i.h } : null; }).filter(Boolean);
  if (!boxes.length) { guideState = null; return { dx: 0, dy: 0 }; }
  const B = { x: Math.min(...boxes.map(b => b.x)), y: Math.min(...boxes.map(b => b.y)) }; B.r = Math.max(...boxes.map(b => b.x + b.w)); B.b = Math.max(...boxes.map(b => b.y + b.h)); B.w = B.r - B.x; B.h = B.b - B.y;
  const moving = new Set(dr.list.map(l => l.q.id)), W = design.w, H = design.h, thr = 5 / dr.k;
  const others = objs().filter(o => !moving.has(o.id) && !o.hidden && lastInfo[o.id] && !lastInfo[o.id].path && !(lastInfo[o.id].w >= W - .01 && lastInfo[o.id].h >= H - .01)).map(o => lastInfo[o.id]);
  const tx = [0, W / 2, W, 2, W - 2], ty = [0, H / 2, H, 2, H - 2];
  others.forEach(i => { tx.push(i.x, i.x + i.w / 2, i.x + i.w); ty.push(i.y, i.y + i.h / 2, i.y + i.h); });
  const best = (edges, targets) => { let b = null; edges.forEach(e0 => targets.forEach(t => { const d = t - e0; if (Math.abs(d) <= thr && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, at: t }; })); return b; };
  const sx = best([B.x, B.x + B.w / 2, B.r], tx), sy = best([B.y, B.y + B.h / 2, B.b], ty);
  const ox = sx ? sx.d : 0, oy = sy ? sy.d : 0, F2 = { x: B.x + ox, y: B.y + oy, r: B.r + ox, b: B.b + oy };
  const lines = []; if (sx) lines.push({ v: true, at: sx.at }); if (sy) lines.push({ v: false, at: sy.at });
  // distances: to the nearest thing on the left and above (objects that overlap in the other direction, else the card edge)
  const gaps = [], my = (F2.y + F2.b) / 2, mx = (F2.x + F2.r) / 2;
  const left = others.filter(i => i.y < F2.b && i.y + i.h > F2.y && i.x + i.w <= F2.x + .01).reduce((m, i) => Math.max(m, i.x + i.w), 0);
  const top = others.filter(i => i.x < F2.r && i.x + i.w > F2.x && i.y + i.h <= F2.y + .01).reduce((m, i) => Math.max(m, i.y + i.h), 0);
  if (F2.x - left > .05) gaps.push({ x1: left, y1: my, x2: F2.x, y2: my, d: F2.x - left });
  if (F2.y - top > .05) gaps.push({ x1: mx, y1: top, x2: mx, y2: F2.y, d: F2.y - top });
  guideState = { lines, gaps }; return { dx: ox, dy: oy };
}
/* ---------- arrange, clipboard, style, groups (T1b.2) ---------- */
const groupOf = id => { const o = byId(id); return o && o.g ? objs().filter(q => q.g === o.g).map(q => q.id) : [id]; };
// leading locked objects (the background) stay at the back: "send to back" puts things just above them
function backFloor(list) { let i = 0; while (i < list.length && list[i].locked && !selIds.includes(list[i].id)) i++; return i; }
function order(how) {
  const list = objs(), sel = list.filter(o => selIds.includes(o.id)); if (!sel.length) return false;
  const before = JSON.stringify(list.map(o => o.id));
  const rest = list.filter(o => !selIds.includes(o.id));
  if (how === "front") design[side] = rest.concat(sel);
  else if (how === "back") { const f = backFloor(list); const keep = list.slice(0, f); design[side] = keep.concat(sel, rest.filter(o => !keep.includes(o))); }
  else if (how === "forward") { const L = list.slice(); for (let i = L.length - 2; i >= 0; i--) if (selIds.includes(L[i].id) && !selIds.includes(L[i + 1].id)) [L[i], L[i + 1]] = [L[i + 1], L[i]]; design[side] = L; }
  else if (how === "backward") { const L = list.slice(), f = backFloor(list); for (let i = Math.max(1, f + 1); i < L.length; i++) if (selIds.includes(L[i].id) && !selIds.includes(L[i - 1].id)) [L[i], L[i - 1]] = [L[i - 1], L[i]]; design[side] = L; }
  if (JSON.stringify(design[side].map(o => o.id)) === before) { design[side] = list; return false; }
  const changed = design[side]; design[side] = list; snap(); design[side] = changed; draw(); return true;
}
let clip = null, clipStyle = null;
function readClip() { if (clip) return clip; try { const c = JSON.parse(localStorage.getItem("tb2_clip") || "null"); return c && Array.isArray(c.objs) ? c : null; } catch (e) { return null; } }
function copySel(cut) {
  const list = objs().filter(o => selIds.includes(o.id)); if (!list.length) return toast("Select something first");
  clip = { objs: JSON.parse(JSON.stringify(list)), at: Date.now() }; try { localStorage.setItem("tb2_clip", JSON.stringify(clip)); } catch (e) { /* too big */ }
  if (cut) del(); toast(`${cut ? "Cut" : "Copied"}: ${list.length > 1 ? list.length + " objects" : (list[0].name || list[0].type)}`);
}
function paste() {
  const c = readClip(); if (!c || !c.objs.length) return toast("Nothing copied yet");
  const gmap = {}, ids = [];
  const fresh = c.objs.map(o0 => { const o = JSON.parse(JSON.stringify(o0)); o.id = newId(o.type === "text" ? "t" : o.type); o.locked = false; delete o.locked;
    if (o.g) o.g = gmap[o.g] || (gmap[o.g] = newId("g").slice(0, 40));
    const clash = objs().some(q => q.x === o.x && q.y === o.y && q.type === o.type);
    if (clash && o.x != null) { o.x = +(o.x + 2).toFixed(2); o.y = +(o.y + 2).toFixed(2); }
    ids.push(o.id); return o; });
  if (objs().length + fresh.length > 400) return toast("400 objects per side at most");
  const test = JSON.parse(JSON.stringify(design)); test[side] = test[side].concat(fresh);
  if (E.validate(test)) return toast("That can't be pasted here", "error");
  snap(); design[side] = objs().concat(fresh); selIds = ids; draw(); toast(`Pasted ${fresh.length > 1 ? fresh.length + " objects" : (fresh[0].name || fresh[0].type)}`);
}
const STYLE_SKIP = ["id", "type", "name", "x", "y", "w", "h", "text", "bind", "rows", "labels", "locked", "hidden", "g", "d", "cx", "cy", "rx", "ry", "r", "x1", "y1", "x2", "y2", "showIf", "prefix", "label", "kind", "n", "ri", "seed", "s"];
function copyStyle() { const o = byId(selIds[0]); if (!o) return toast("Select something first");
  const st2 = {}; Object.keys(o).forEach(k => { if (!STYLE_SKIP.includes(k)) st2[k] = JSON.parse(JSON.stringify(o[k])); });
  clipStyle = { type: o.type, style: st2, main: MAIN_COL[o.type] ? o[MAIN_COL[o.type]] : null }; toast("Style copied: select something and choose Paste style"); }
function pasteStyle() {
  if (!clipStyle) return toast("Copy a style first"); const list = selIds.map(byId).filter(o => o && !o.locked); if (!list.length) return toast("Select something first");
  const before = JSON.stringify(design);
  list.forEach(o => { if (o.type === clipStyle.type) Object.assign(o, JSON.parse(JSON.stringify(clipStyle.style))); else if (clipStyle.main && MAIN_COL[o.type]) o[MAIN_COL[o.type]] = clipStyle.main; });
  if (E.validate(design)) { design = JSON.parse(before); return toast("That style can't be used here", "error"); }
  hist.push(before); fut = []; markDirty(); draw(); toast("Style pasted");
}
function group() { const list = selIds.map(byId).filter(Boolean); if (list.length < 2) return toast("Select 2 or more to group"); snap(); const g = newId("g").slice(0, 40); list.forEach(o => { o.g = g; }); draw(); toast(`Grouped ${list.length} objects`); }
function ungroup() { const list = selIds.map(byId).filter(o => o && o.g); if (!list.length) return toast("Nothing grouped is selected"); snap(); list.forEach(o => { delete o.g; }); draw(); toast("Ungrouped"); }
/* I2b: THE BACKGROUND. Objects marked bg (or, before any is marked: the run of plain shapes / pictures at the bottom) lock and unlock together.
   Locked: a click on the card goes to the text and photos above; the background stays editable from Layers or the Colours panel. */
let bgHinted = false;
const BG_TYPES = ["rect", "path", "shape", "burst", "splash", "ellipse", "image", "line"];
function bgIds() { const L = objs(); let ids = L.filter(o => o.bg).map(o => o.id);
  if (!ids.length) { for (const o of L) { if (!BG_TYPES.includes(o.type) || o.bind) break; ids.push(o.id); } }
  const gs = new Set(L.filter(o => ids.includes(o.id) && o.g).map(o => o.g)); return L.filter(o => ids.includes(o.id) || (o.g && gs.has(o.g) && BG_TYPES.includes(o.type))).map(o => o.id); }
function bgLocked() { const ids = bgIds(); return ids.length > 0 && ids.every(id => byId(id) && byId(id).locked); }
function bgToggle() { const ids = bgIds(); if (!ids.length) return toast("No background found: mark plain shapes as background in Properties"); snap(); const on = !bgLocked();
  ids.forEach(id => { const o = byId(id); o.bg = true; if (on) o.locked = true; else delete o.locked; }); if (on) selIds = selIds.filter(id => !ids.includes(id));
  toast(on ? `Background locked (${ids.length} part${ids.length > 1 ? "s" : ""}): clicks go to the text and photos. Pick a part in Layers to change it` : "Background unlocked: click a part of it to change it"); draw(); }
function bgButton() { const b = $("tb2BgLock"); if (!b) return; const ids = bgIds(), on = bgLocked(); b.setAttribute("aria-pressed", String(on)); b.disabled = !ids.length;
  b.innerHTML = ic(on ? "lock" : "lock-open") + `<span>${on ? "Background locked" : "Background unlocked"}</span>`; }
// I2b: the font of the selected text(s), next to Align
const FONT_KEYS = ["text", "rows", "sign"];
function footFont() { const sel = $("tb2FootFont"); if (!sel) return; const list = selIds.map(byId).filter(o => o && FONT_KEYS.includes(o.type));
  const fs = [...new Set(list.map(o => o.font || (o.type === "rows" ? "Tinos" : "Arimo")))]; sel.disabled = !list.length;
  sel.innerHTML = (fs.length === 1 ? "" : `<option value="">${list.length ? "Mixed fonts" : "Font"}</option>`) + (list.length ? fontOpts(fs.length === 1 ? fs[0] : "") : ""); if (fs.length === 1) sel.value = fs[0]; }
function lockToggle() { const list = selIds.map(byId).filter(Boolean); if (!list.length) return; snap(); const on = !list.every(o => o.locked); list.forEach(o => { if (on) o.locked = true; else delete o.locked; }); draw(); toast(on ? "Locked: it can't be moved by mistake (unlock from right-click or Layers)" : "Unlocked"); }
function hideSel() { const list = selIds.map(byId).filter(Boolean); if (!list.length) return; snap(); list.forEach(o => { o.hidden = true; }); selIds = []; draw(); toast("Hidden (show it again from Layers)"); }
function toOtherSide() {
  const list = objs().filter(o => selIds.includes(o.id)); if (!list.length) return; const other = side === "front" ? "back" : "front";
  if (design[other].length + list.length > 400) return toast("400 objects per side at most");
  snap(); design[side] = objs().filter(o => !selIds.includes(o.id));
  list.forEach(o => { if (design[other].some(q => q.id === o.id)) o.id = newId(o.type); });
  design[other] = design[other].concat(list); selIds = []; draw(); toast(`Moved to the ${other} side`);
}
function selectAll() { selIds = objs().filter(o => !o.locked && !o.hidden).map(o => o.id); draw(); }

/* ---------- right-click menu (T1b.2) ---------- */
function closeMenu() { const m = $("tb2Menu"); if (m) m.hidden = true; }
function openMenu(x, y, under) {
  const m = $("tb2Menu"), n = selIds.length, one = n === 1 ? byId(selIds[0]) : null, any = n > 0, c = readClip();
  const anyG = selIds.some(id => (byId(id) || {}).g), allLocked = any && selIds.every(id => (byId(id) || {}).locked);
  const it = (act, label, key, on = true) => `<button type="button" role="menuitem" data-act="${act}" ${on ? "" : "disabled"}><span>${label}</span>${key ? `<kbd>${key}</kbd>` : ""}</button>`;
  let h = "";
  if (any) h += it("cut", "Cut", "Ctrl+X") + it("copy", "Copy", "Ctrl+C");
  h += it("paste", "Paste", "Ctrl+V", !!(c && c.objs.length));
  if (any) h += it("dup", "Duplicate", "Ctrl+D") + it("del", "Delete", "Del") + "<hr>" +
    it("front", "Bring to front", "Ctrl+Alt+]") + it("forward", "Bring forward", "Ctrl+]") + it("backward", "Send backward", "Ctrl+[") + it("back", "Send to back", "Ctrl+Alt+[") + "<hr>" +
    (n > 1 ? it("group", "Group", "Ctrl+G") : "") + (anyG ? it("ungroup", "Ungroup", "Ctrl+U") : "") +
    it("lock", allLocked ? "Unlock" : "Lock", "Ctrl+L") + it("hide", "Hide") + "<hr>" +
    it("cstyle", "Copy style", "Ctrl+Alt+C") + it("pstyle", "Paste style", "Ctrl+Alt+V", !!clipStyle) +
    it("side", `Move to the ${side === "front" ? "back" : "front"} side`) + (one && one.type === "text" && one.text != null && one.bind == null ? it("edit", "Edit text", "Double-click") : "") + it("props", "Properties");
  else h += it("all", "Select all", "Ctrl+A");
  if (under && under.length > 1) h += `<hr><p class="tb2-menuhead">Objects here</p>` + under.slice(0, 8).map(id => { const o = byId(id); return o ? `<button type="button" role="menuitem" data-pick="${esc(id)}"${selIds.includes(id) ? ' class="on"' : ""}><span>${esc(o.name || o.type)}${o.locked ? " (locked)" : ""}</span></button>` : ""; }).join("");
  m.innerHTML = h; m.hidden = false;
  const W = m.offsetWidth || 230, H = m.offsetHeight || 400;
  m.style.left = Math.max(4, Math.min(x, innerWidth - W - 4)) + "px"; m.style.top = Math.max(4, Math.min(y, innerHeight - H - 4)) + "px";
  const b = m.querySelector("button:not([disabled])"); if (b) b.focus();
}
function menuAct(a) {
  closeMenu();
  ({ cut: () => copySel(true), copy: () => copySel(false), paste, dup, del, front: () => order("front"), forward: () => order("forward"), backward: () => order("backward"), back: () => order("back"),
     group, ungroup, lock: lockToggle, hide: hideSel, cstyle: copyStyle, pstyle: pasteStyle, side: toOtherSide, all: selectAll,
     edit: () => editTextOnCard(selIds[0]), props: () => { inspClosed = false; panels(); }, savecopy: saveCopy, discard: discardChanges, rmdesign: removeThisDesign, useprint: usePrint }[a] || (() => {}))();
}

// Layers drag: dropped above a row (in front of it) or below it (behind it)
function moveLayer(id, targetId, above) {
  if (id === targetId) return; const list = objs().slice(), from = list.findIndex(o => o.id === id); if (from < 0) return;
  const [o] = list.splice(from, 1); let t = list.findIndex(q => q.id === targetId); if (t < 0) return;
  list.splice(above ? t + 1 : t, 0, o); snap(); design[side] = list; selIds = [id]; draw();
}
/* ---------- type on the card (T1b.2): double-click a fixed text ---------- */
function editTextOnCard(id) {
  const o = byId(id), i = lastInfo[id]; if (!o || !i || document.querySelector(".tb2-inedit")) return;
  if (o.type !== "text") { inspClosed = false; selIds = [id]; draw(); return; }
  if (o.bind != null || o.text == null) { selIds = [id]; inspClosed = false; draw(); const b = document.querySelector('#tb2Insp [data-k="bind"]'); if (b) b.focus();
    return toast(`This text shows ${o.bind && o.bind.startsWith("brand:") ? "the school's details" : E.meanLabel(o.bind, preview) + " of each student"}: choose what it shows in Properties`); }
  if (o.locked) return toast("Unlock it first (right-click → Unlock)");
  const brd = $("tb2Board"), ta = document.createElement("textarea");
  ta.className = "tb2-inedit"; ta.value = o.text; ta.maxLength = 300; ta.setAttribute("aria-label", "Edit text");
  const fs = (o.size || 3) * S;
  Object.assign(ta.style, { left: i.x * S + "px", top: i.y * S + "px", width: Math.max(i.w, 10) * S + "px", minHeight: Math.max(i.h, o.size * 1.4) * S + "px", fontSize: fs + "px",
    fontFamily: `"${o.font || "Arimo"}"`, fontWeight: o.weight || 400, color: E.col(o.color || "#111", pv()), textAlign: { l: "left", c: "center", r: "right" }[o.align || "l"], lineHeight: 1.15 });
  brd.appendChild(ta); ta.focus(); ta.select();
  let done = false;
  const finish = keep => { if (done) return; done = true; const v = ta.value.replace(/\s+$/, "").slice(0, 300); ta.remove();
    if (keep && v !== o.text) { snap(); o.text = v; } draw(); };
  ta.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); finish(false); } else if (e.key === "Enter" && !e.shiftKey && !(o.lines > 1)) { e.preventDefault(); finish(true); } });
  ta.addEventListener("blur", () => finish(true));
  ta.addEventListener("pointerdown", e => e.stopPropagation());
}

/* ---------- edits ---------- */
function setSel(ids) { selIds = ids; closeCp(); draw(); }
function dup() { if (!selIds.length) return; snap(); const n = []; for (const id of selIds) { const o = byId(id); if (!o) continue; const c = JSON.parse(JSON.stringify(o)); c.id = newId(o.type); c.name = ((o.name || o.type) + " copy").slice(0, 300); if (c.x != null) { c.x += 2; c.y += 2; } objs().push(c); n.push(c.id); } selIds = n; draw(); }
function del() { if (!selIds.length) return; snap(); design[side] = objs().filter(o => !selIds.includes(o.id)); selIds = []; draw(); }
const BASE = {
  text: { type: "text", name: "Text", x: 8, y: 60, w: 38, h: 4, text: "New text", font: "Poppins", size: 2.8, weight: 600, color: "#111111", align: "c" },
  rows: { type: "rows", name: "Details rows", x: 4, y: 58, w: 46, rows: ["dob", "phone"], labels: {}, layout: "colon", labelW: 14, size: 2.3, font: "Arimo", labelColor: "#111111", valueColor: "#111111", hang: true, style: "plain", sep: "none", lines: 2 },
  photo: { type: "photo", name: "Photo frame", x: 19, y: 30, w: 16, h: 19, shape: "rounded", ring: .6, ringColor: "@c1" },
  rect: { type: "rect", name: "Shape", x: 10, y: 60, w: 20, h: 8, fill: "@c2", r: 1.5 },
  logo: { type: "logo", name: "School logo", x: 21, y: 30, w: 12, h: 12 },
  sign: { type: "sign", name: "Signature", x: 36, y: 72, w: 13, h: 7 },
  qr: { type: "qr", name: "QR code", x: 36, y: 62, w: 12, h: 12 }
};
const NUM = ["rot", "x", "y", "w", "h", "size", "stretch", "outline", "labelW", "lines", "ring", "op", "r", "weight", "strokeW", "shadowDist", "shadowAngle", "shadowBlur", "s", "sw"];   // s / sw: icon size and line thickness were saved as text before T1b.4

function wire() {
  // icons into the static buttons
  // icon + a short word under it (rail), so every tool says what it is
  const put = (sel, n) => document.querySelectorAll(sel).forEach(b => { b.innerHTML = ic(n) + (b.dataset.label ? `<span>${esc(b.dataset.label)}</span>` : ""); });
  [["[data-tool=select]", "pointer"], ["[data-add=text]", "typography"], ["[data-add=rows]", "list-details"], ["[data-add=photo]", "user-square-rounded"], ["[data-add=rect]", "square-rounded"],
   ["[data-add=logo]", "shield"], ["[data-add=sign]", "signature"], ["[data-add=qr]", "qrcode"], ["#tb2Undo", "arrow-back-up"], ["#tb2Redo", "arrow-forward-up"],
   ["[data-al=l]", "layout-align-left"], ["[data-al=c]", "layout-align-center"], ["[data-al=r]", "layout-align-right"], ["[data-al=t]", "layout-align-top"], ["[data-al=m]", "layout-align-middle"],
   ["[data-al=b]", "layout-align-bottom"], ["[data-al=dh]", "layout-distribute-vertical"], ["[data-al=dv]", "layout-distribute-horizontal"], ["#tb2Guides", "border-outer"],
   ["#tb2ZoomOut", "minus"], ["#tb2ZoomIn", "plus"], ["#tb2Help", "help"], ["#tb2Focus", "maximize"], ["[data-panel=fields]", "database"], ["[data-panel=layers]", "stack-2"],
   ["#tb2SaveMore", "chevron-down"], ["#tb2Discard", "x"], ["#tb2InspBtn", "adjustments-horizontal"], ["#tb2SideClose", "x"], ["[data-panel=brand]", "building"], ["[data-panel=colors]", "palette"], ["[data-panel=add]", "square-rounded"], ["#tb2Prev", "chevron-left"], ["#tb2Next", "chevron-right"]].forEach(([s, n]) => put(s, n));

  wireBrand();
  // one School box: the school the card is made for, shown with its own logo, colours and students
  $("tb2ChangeSchoolBtn").onclick = () => changeSchool();
  $("tb2UseFor").onchange = e => { st.useFor = e.target.value; markDirty(); };
  document.querySelectorAll("[data-show]").forEach(b => b.onclick = () => { showNames = b.dataset.show === "names"; document.querySelectorAll("[data-show]").forEach(x => x.setAttribute("aria-pressed", x === b)); draw(); });
  $("tb2Prev").onclick = () => flip(-1);
  $("tb2Next").onclick = () => flip(1);
  $("tb2Match").addEventListener("change", e => { const m = e.target.dataset.match; if (!m) return;
    if (e.target.value === "") delete preview.map[m]; else preview.map[m] = e.target.value === "none" ? "" : e.target.value;
    delete preview.guessed[m]; brandChanged(); markBrandSave(); setSamplesKeep(); });
  $("tb2Insp").addEventListener("change", async e => { if (e.target.dataset.uppic && e.target.files[0]) return uploadPicture(e.target.files[0], false, "pic", e.target.dataset.uppic);
    const w = e.target.dataset.up; if (!w || !e.target.files[0]) return;
    const white = document.querySelector(`[data-upwhite="${w}"]`); await uploadBrand(w, e.target.files[0], white ? white.checked : w === "sign"); });
  $("tb2Name").oninput = e => { st.name = e.target.value; markDirty(); };
  $("tb2CardType").onchange = e => { st.cardType = e.target.value; markDirty(); sIdx = 0; refreshPreview(); brandPanel(); };
  $("tb2Sample").onchange = e => { if (e.target.value === "load") loadReal(); else { sIdx = +e.target.value || 0; draw(); } };
  document.querySelectorAll("[data-side]").forEach(b => b.onclick = () => { side = b.dataset.side; document.querySelectorAll("[data-side]").forEach(x => x.setAttribute("aria-pressed", x === b)); selIds = []; draw(); });
  $("tb2Guides").onclick = () => { guides = !guides; $("tb2Guides").setAttribute("aria-pressed", guides); draw(); };
  $("tb2ZoomIn").onclick = () => zoomTo(S * 1.25);
  $("tb2ZoomOut").onclick = () => zoomTo(S / 1.25);
  $("tb2ZoomSel").onchange = e => { const v = e.target.value; e.target.value = ""; if (v === "fit") fitCard(); else if (v) zoomTo(+v / 100 * PX_MM); };
  const bench = $("tb2Bench");
  // mouse wheel, touchpad and pinch zoom at the pointer (like CorelDRAW)
  bench.addEventListener("wheel", e => { e.preventDefault(); const r = bench.getBoundingClientRect(); let dy = e.deltaY; if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400;
    zoomTo(S * Math.exp(-Math.max(-120, Math.min(120, dy)) * (e.ctrlKey ? .01 : .0018)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  bench.addEventListener("scroll", () => rulers());
  // move the view: hold Space and drag, or drag with the middle button
  let pan = null, spaceDown = false;
  bench.addEventListener("pointerdown", e => { if (!(e.button === 1 || spaceDown)) return; e.preventDefault(); e.stopPropagation();
    pan = { x: e.clientX, y: e.clientY, sl: bench.scrollLeft, st: bench.scrollTop }; bench.classList.add("is-panning"); try { bench.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ } }, true);
  bench.addEventListener("mousedown", e => { if (e.button === 1) e.preventDefault(); });   // no browser auto-scroll
  // a plain drag on the grey area or on something locked (like the background) moves the view; a click there clears the selection
  let pend = null;
  bench.addEventListener("pointerdown", e => { if (e.button !== 0 || pan) return; pend = { x: e.clientX, y: e.clientY, sl: bench.scrollLeft, st: bench.scrollTop, on: false, out: !(e.target.closest && e.target.closest("#tb2Card")) }; });
  window.addEventListener("pointermove", e => { if (!pend) return; const dx = e.clientX - pend.x, dy = e.clientY - pend.y;
    if (!pend.on && Math.hypot(dx, dy) > 4) { pend.on = true; bench.classList.add("is-panning"); }
    if (pend.on) { bench.scrollLeft = pend.sl - dx; bench.scrollTop = pend.st - dy; } });
  window.addEventListener("pointerup", () => { if (pend) { if (pend.on) bench.classList.remove("is-panning"); else if (pend.out && selIds.length) setSel([]); pend = null; } });
  window.addEventListener("pointermove", e => { if (!pan) return; bench.scrollLeft = pan.sl - (e.clientX - pan.x); bench.scrollTop = pan.st - (e.clientY - pan.y); });
  window.addEventListener("pointerup", () => { if (pan) { pan = null; bench.classList.remove("is-panning"); } });
  const typing = () => /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || "") || [...document.querySelectorAll(".tb2-dlg")].some(d => !d.hidden);
  document.addEventListener("keydown", e => { if (e.code === "Space" && !typing()) { e.preventDefault(); if (!spaceDown) { spaceDown = true; bench.classList.add("can-pan"); } } });
  document.addEventListener("keyup", e => { if (e.code === "Space") { spaceDown = false; bench.classList.remove("can-pan"); } });
  window.addEventListener("blur", () => { spaceDown = false; bench.classList.remove("can-pan"); });
  // panels
  document.querySelectorAll("[data-panel]").forEach(b => b.onclick = () => { sidePanel = sidePanel === b.dataset.panel ? "" : b.dataset.panel; panels(); });
  $("tb2SideClose").onclick = () => { sidePanel = ""; panels(); };
  $("tb2InspBtn").onclick = () => { inspClosed = !inspClosed; if (!inspClosed && !selIds.length) toast("Select something on the card to see its properties"); panels(); };
  $("tb2Insp").addEventListener("click", e => { if (e.target.closest("#tb2InspClose")) { inspClosed = true; panels(); } });
  $("tb2Help").onclick = () => openDlg("tb2HelpDlg");
  // full screen: the app's top bar steps aside, and the browser goes full screen when it allows
  const focusOn = on => { document.body.classList.toggle("tb2-focus", on); try { localStorage.setItem("tb2_focus", on ? "1" : ""); } catch (err) { /* ignore */ } $("tb2Focus").setAttribute("aria-pressed", on); $("tb2Focus").innerHTML = ic(on ? "minimize" : "maximize"); fitHeight(); };
  $("tb2Focus").onclick = () => { const on = !document.body.classList.contains("tb2-focus"); focusOn(on);
    try { if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (err) { /* not allowed */ } };
  document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && document.body.classList.contains("tb2-focus") && wasFull) focusOn(false); wasFull = !!document.fullscreenElement; });
  let wasFull = false;
  try { if (localStorage.getItem("tb2_focus") === "1") focusOn(true); } catch (err) { /* ignore */ }
  $("tb2Undo").onclick = () => { if (!hist.length) return toast("Nothing to undo"); fut.push(JSON.stringify(design)); design = JSON.parse(hist.pop()); selIds = selIds.filter(id => byId(id)); markDirty(); draw(); };
  $("tb2Redo").onclick = () => { if (!fut.length) return toast("Nothing to redo"); hist.push(JSON.stringify(design)); design = JSON.parse(fut.pop()); selIds = selIds.filter(id => byId(id)); markDirty(); draw(); };
  $("tb2Checks").onclick = () => $("tb2ChecksBox").classList.toggle("on");
  $("tb2CheckList").onclick = e => { const li = e.target.closest("[data-id]"); if (!li) return; if (li.dataset.id) setSel([li.dataset.id]); else { sidePanel = "brand"; panels(); } };
  $("tb2Layers").onclick = e => { const up = e.target.closest("[data-up]"), lk = e.target.closest("[data-lock]"), ey = e.target.closest("[data-eye]"), list = objs();
    if (up) { snap(); const i = list.findIndex(o => o.id === up.dataset.up); if (i > -1 && i < list.length - 1) [list[i], list[i + 1]] = [list[i + 1], list[i]]; draw(); return; }
    if (lk) { snap(); const o = byId(lk.dataset.lock); if (o) o.locked = !o.locked; draw(); return; }
    if (ey) { snap(); const o = byId(ey.dataset.eye); if (o) o.hidden = !o.hidden; draw(); return; }
    const r = e.target.closest(".tb2-lay"); if (!r) return; const id0 = r.dataset.id;
    if (e.ctrlKey || e.metaKey) setSel(selIds.includes(id0) ? selIds.filter(x => x !== id0) : selIds.concat(id0));   // Ctrl+click: add / remove (T1b.5)
    else setSel(e.shiftKey ? [...new Set(selIds.concat(id0))] : [id0]); };
  $("tb2Fields").onclick = e => {
    if (e.target.closest("[data-photo]")) { const ph = objs().find(o => o.type === "photo"); if (ph) { setSel([ph.id]); return; } $("tb2Card") && document.querySelector('[data-add="photo"]').click(); return; }
    if (e.target.closest("[data-idmark]")) { const mk = objs().find(o => o.name === "ID mark"); if (mk) { setSel([mk.id]); return; } addIdMark(); return; }
    const b = e.target.closest("[data-m]"); if (!b) return; const m = b.dataset.m; snap();
    const rows = objs().find(o => o.type === "rows");
    if (rows && !["name", "class_section", "sr_no", "student_id"].includes(m)) { if (!rows.rows.includes(m)) { if (rows.rows.length >= 30) return toast("30 rows at most"); rows.rows.push(m); toast(`${E.meanLabel(m, preview)} added as a row`); } else toast(`${E.meanLabel(m, preview)} is already in the rows`); selIds = [rows.id]; }
    else { const id = newId("t"); objs().push({ id, type: "text", name: E.meanLabel(m, preview), x: 6, y: 60, w: 42, h: 4, bind: m, font: "Arimo", size: 2.6, weight: 700, color: "#111111", align: "c", fit: .75 }); selIds = [id]; }
    draw(); };
  document.querySelector(".tb2-rail").onclick = e => { const b = e.target.closest("button"); if (!b || !b.dataset.add) return; snap(); const id = newId(b.dataset.add);
    const o = Object.assign({ id }, JSON.parse(JSON.stringify(BASE[b.dataset.add])));
    if (o.w != null) o.w = Math.min(o.w, design.w - 4); if (o.x != null) o.x = Math.max(2, Math.min(o.x, design.w - (o.w || 10) - 2));
    if (o.y != null) o.y = Math.max(2, Math.min(o.y, design.h - (o.h || (o.type === "rows" ? 14 : 10)) - 2));
    objs().push(o); selIds = [id]; draw(); };

  const insp = $("tb2Insp");
  insp.addEventListener("input", e => { const k = e.target.dataset.k; if (!k) return; const o = byId(selIds[0]); if (!o) return; let v = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    if (!insp._snapped) { snap(); insp._snapped = 1; } else markDirty();
    if (k === "fitOn") o.fit = v ? .75 : 0;
    else if (k === "fitPct") o.fit = Math.min(1, Math.max(.4, (parseFloat(v) || 75) / 100));
    else if (k === "badgeOn") { if (v) o.badge = "@c1"; else delete o.badge; }
    else if (k === "shadowOn") { if (v) o.shadow = 1; else delete o.shadow; }
    else if (k === "opPct") { const n = Math.max(5, Math.min(100, +v || 100)); if (n >= 100) delete o.op; else o.op = n / 100; const sp = e.target.nextElementSibling; if (sp) sp.textContent = n + "%"; }
    else if (k === "shadowOpPct") { o.shadowOp = Math.max(0, Math.min(100, parseFloat(v) || 0)) / 100; }
    else if (k === "gangle") { const g = gparse(o.fill); if (g) { g.angle = parseFloat(v) || 0; o.fill = gbuild(g); } }
    else if (/^gpos\d$/.test(k)) { const g = gparse(o.fill), i = +k.slice(4); if (g && g.stops[i]) { g.stops[i].p = Math.max(0, Math.min(100, parseFloat(v) || 0)); o.fill = gbuild(g); } }   // I2a
    else if (k === "bgOn") { const ids = bgIds(); objs().forEach(q => { if (ids.includes(q.id)) q.bg = true; }); if (v) o.bg = true; else delete o.bg; }   // I2b: the guessed set becomes marked
    else if (k === "skewDeg") { const n = Math.max(-60, Math.min(60, parseFloat(v) || 0)); if (Math.abs(n) < .05) delete o.skew; else o.skew = +n.toFixed(1); }
    else if (k === "dashed") { if (v) o.dashed = true; else delete o.dashed; }
    else if (k === "repeat") { if (v) o.repeat = true; else delete o.repeat; }
    else if (k === "photoFrom") { if (v) o.bind = v; else delete o.bind; }
    else if (k === "qrHold") { if (v === "auto") delete o.qrHold; else { if (v === "custom" && !Array.isArray(o.qrFields)) { const cur = (lastInfo[o.id] && lastInfo[o.id].qr && lastInfo[o.id].qr.lines) || []; o.qrFields = cur.map(l => l.key).filter(x => x !== "note"); } o.qrHold = v; } }   // Q1: custom starts from what it holds now
    else if (k.startsWith("qrf:")) { const f = k.slice(4), L2 = (o.qrFields || []).filter(x => x !== f); if (v) L2.push(f); o.qrFields = L2.slice(0, 20); }
    else if (k === "qrFull") { if (v) o.qrFull = true; else delete o.qrFull; }
    else if (k === "qrNote") { const t = String(v).replace(/\s+/g, " ").slice(0, 120); if (t.trim()) o.qrNote = t; else delete o.qrNote; }
    else if (k === "signBold") o.weight = v ? 700 : 400;
    else if (k === "italic" && o.type === "sign") o.italic = !!v;
    else if (k === "label" && o.type === "sign") o.label = String(v).replace(/\s+/g, " ").slice(0, 60);
    else if (k === "sepOn") o.sep = v ? "dotted" : "none";
    else if (k === "upper") o.upper = e.target.type === "checkbox" ? v : !!v;
    else if (k === "bind") { if (v) { o.bind = v; delete o.text; } else { delete o.bind; if (o.text == null) o.text = "Text"; } }
    else if (k === "lines") o.lines = Math.max(1, Math.min(6, Math.round(parseFloat(v) || 1)));
    else if (k === "rot") { const n = ((parseFloat(v) || 0) % 360 + 540) % 360 - 180; if (Math.abs(n) < .05) delete o.rot; else o.rot = +n.toFixed(1); }
    else if (NUM.includes(k)) { const n = parseFloat(v); o[k] = isFinite(n) ? Math.max(-1000, Math.min(1000, n)) : 0; }
    else if (e.target.tagName === "SELECT" && v === "custom") return;
    else o[k] = String(v).slice(0, 300);
    if (e.target.closest(".tb2-slide")) e.target.closest(".tb2-slide").querySelectorAll(`[data-k="${k}"]`).forEach(x => { if (x !== e.target) x.value = e.target.value; });   // slider and number box stay together (T1b.5)
    if (e.target.tagName !== "SELECT" && e.target.type !== "checkbox") { redrawCardOnly(); if (o.type === "qr") qrRefresh(o); } else draw(); });
  insp.addEventListener("change", () => { insp._snapped = 0; });
  insp.addEventListener("click", e => { const o = byId(selIds[0]); if (!o) return; const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.cp && /^@(gs\d|pat)$/.test(b.dataset.cp)) { const key = b.dataset.cp, g = gparse(o.fill), si = key === "@pat" ? -1 : +key.slice(3); cpSnapped = false;
      const cur = key === "@pat" ? String(o.fill).split(":")[2] : g.stops[si].c;
      openCp(b, cur, (v, live) => { if (isGrad(v)) return; const f0 = o.fill; let nf;
        if (key === "@pat") { const p2 = String(o.fill).split(":"); p2[2] = v; nf = p2.join(":"); } else { const g2 = gparse(o.fill); g2.stops[si].c = v; nf = gbuild(g2); }
        if (!cpSnapped) { snap(); cpSnapped = true; } else markDirty(); o.fill = nf;
        if (E.validate(design)) { o.fill = f0; toast("That colour can't be used there", "error"); return; } if (live) redrawCardOnly(); else { cpSnapped = false; draw(); } }, key === "@pat" ? "Pattern colour" : "Gradient colour"); return; }
    if (b.dataset.cp) { const key = b.dataset.cp, cur = key === "@main" ? o[MAIN_COL[o.type]] : key === "shadowColor" ? (o.shadowColor || "#000000") : o[key]; cpSnapped = false;
      openCp(b, cur, (v, live) => applyColour(key, v, live), (b.closest(".tb2-lab") || b).firstChild.textContent.trim() || "Colour"); return; }
    if (b.dataset.unclip) { snap(); delete o.clipD; delete o.clipEO; draw(); return; }   // I2a
    if (b.dataset.np) { snap(); selIds.map(byId).filter(Boolean).forEach(q => { if (b.dataset.np === "1") q.noPrint = true; else delete q.noPrint; }); draw(); return; }
    if (b.dataset.signlab !== undefined) { snap(); o.label = b.dataset.signlab; draw(); return; }
    if (b.dataset.flip) { snap(); if (o[b.dataset.flip]) delete o[b.dataset.flip]; else o[b.dataset.flip] = true; draw(); return; }
    if (b.dataset.shp) { snap(); selIds.map(byId).filter(Boolean).forEach(q => setShadow(q, b.dataset.shp)); draw(); return; }
    if (b.dataset.border) { snap(); if (b.dataset.border === "none") { delete o.stroke; delete o.strokeW; delete o.dashed; } else { o.stroke = o.stroke || "#111111"; o.strokeW = o.strokeW || .3; if (b.dataset.border === "dashed") o.dashed = true; else delete o.dashed; } draw(); return; }
    if (b.dataset.fillmode) { const g = gparse(o.fill); snap();
      if (b.dataset.fillmode === "grad" && !g) { const base = !o.fill || isGrad(o.fill) ? "@c1" : o.fill; o.fill = `lin:90:${base}:${/^@c\d$/.test(base) ? base + "-35" : "#ffffff"}`; }
      else if (b.dataset.fillmode === "solid" && (g || String(o.fill).startsWith("pat:"))) o.fill = g ? g.a : (String(o.fill).split(":")[2] || "#ffffff");
      if (E.validate(design)) { $("tb2Undo").click(); return toast("That can't be used there", "error"); } draw(); return; }
    if (b.dataset.gadd || b.dataset.gdel) { const g = gparse(o.fill); if (!g) return; snap();   // I2a: 2-8 colours
      if (b.dataset.gdel) g.stops.splice(+b.dataset.gdel, 1);
      else { let at = 0; for (let i = 1; i < g.stops.length - 1; i++) if (g.stops[i + 1].p - g.stops[i].p > g.stops[at + 1].p - g.stops[at].p) at = i;   // into the widest gap
        const A = g.stops[at], B = g.stops[at + 1]; g.stops.splice(at + 1, 0, { c: /^@mix/.test(A.c) ? B.c : A.c, p: +((A.p + B.p) / 2).toFixed(1) }); }
      o.fill = gbuild(g); draw(); return; }
    if (b.dataset.gtype) { const g = gparse(o.fill); if (!g || g.type === b.dataset.gtype) return; snap(); g.type = b.dataset.gtype; if (g.type === "lin") g.angle = 90; o.fill = gbuild(g); draw(); return; }
    if (b.dataset.ring) { snap(); if (b.dataset.ring === "none") { o.ring = 0; delete o.ring2; } else { o.ring = o.ring || .6; if (!o.ringColor) o.ringColor = "#ffffff"; if (b.dataset.ring === "double") o.ring2 = true; else delete o.ring2; } draw(); return; }
    if (b.dataset.set) { snap(); o[b.dataset.set] = b.dataset.v; draw(); }
    else if (b.dataset.rup != null) { snap(); const i = +b.dataset.rup; if (i > 0) [o.rows[i - 1], o.rows[i]] = [o.rows[i], o.rows[i - 1]]; draw(); }
    else if (b.dataset.rdel != null) { snap(); o.rows.splice(+b.dataset.rdel, 1); draw(); }
    else if (b.id === "tb2Dup") dup(); else if (b.id === "tb2Del") del(); });

  // I2b: Align as one named menu; Background lock; font of the selection
  const alBtn = $("tb2AlignBtn"), alMenu = $("tb2AlignMenu");
  if (alBtn && alMenu) { const shut = () => { alMenu.hidden = true; alBtn.setAttribute("aria-expanded", "false"); };
    alBtn.onclick = e => { e.stopPropagation(); const open = alMenu.hidden; alMenu.hidden = !open; alBtn.setAttribute("aria-expanded", String(open));
      if (open) { alMenu.style.left = ""; try { const r = alMenu.getBoundingClientRect(), vw = document.documentElement.clientWidth || window.innerWidth;   // stays on the screen (phones)
          if (r.right > vw - 8) { const shift = Math.max(8 - r.left, vw - 8 - r.right); alMenu.style.left = shift + "px"; } } catch (er) { /* keep it where it is */ }
        const f = alMenu.querySelector("[data-al]"); if (f) f.focus(); } };
    alMenu.addEventListener("click", e => { e.stopPropagation(); if (e.target.closest("[data-al]")) shut(); });
    document.addEventListener("click", e => { if (!alMenu.hidden && !e.target.closest(".tb2-alwrap")) shut(); });
    alMenu.addEventListener("keydown", e => { if (e.key === "Escape") { shut(); alBtn.focus(); } const its = [...alMenu.querySelectorAll("[data-al]")], at = its.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = its[(at + (e.key === "ArrowDown" ? 1 : its.length - 1)) % its.length]; if (n) n.focus(); } }); }
  if ($("tb2BgLock")) $("tb2BgLock").onclick = bgToggle;
  if ($("tb2FootFont")) $("tb2FootFont").onchange = e => { const v = e.target.value; if (!v || !E.FONTS.includes(v)) return; const list = selIds.map(byId).filter(o => o && FONT_KEYS.includes(o.type)); if (!list.length) return;
    snap(); list.forEach(o => { o.font = v; }); draw(); };
  document.querySelectorAll("[data-al]").forEach(b => b.onclick = () => { const list = selIds.map(byId).filter(o => o && o.x != null && !o.locked); if (!list.length) return toast("Select something first");
    const a = b.dataset.al, mode = $("tb2AlignTo").value, sc = scene(); const bb = list.map(o => ({ o, i: lastInfo[o.id] || o }));
    let R; if (mode === "sel" && list.length > 1) { const x0 = Math.min(...bb.map(q => q.i.x)), y0 = Math.min(...bb.map(q => q.i.y)), x1 = Math.max(...bb.map(q => q.i.x + q.i.w)), y1 = Math.max(...bb.map(q => q.i.y + q.i.h)); R = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; }
    else if (mode === "safe") R = { x: 2, y: 2, w: sc.w - 4, h: sc.h - 4 }; else R = { x: 0, y: 0, w: sc.w, h: sc.h };
    if ((a === "dh" || a === "dv") && list.length < 3) return toast("Select 3 or more to distribute");
    snap();
    if (a === "dh" || a === "dv") { const k = a === "dh" ? "x" : "y", d = a === "dh" ? "w" : "h"; bb.sort((p, q) => p.i[k] - q.i[k]); const first = bb[0].i[k], last = bb[bb.length - 1].i[k] + bb[bb.length - 1].i[d]; const tot = bb.reduce((s, q) => s + q.i[d], 0); const gap = (last - first - tot) / (bb.length - 1); let pos = first; bb.forEach(q => { q.o[k] = +pos.toFixed(2); pos += q.i[d] + gap; }); }
    else bb.forEach(({ o, i }) => { if (a === "l") o.x = R.x; if (a === "r") o.x = +(R.x + R.w - i.w).toFixed(2); if (a === "c") o.x = +(R.x + (R.w - i.w) / 2).toFixed(2); if (a === "t") o.y = R.y; if (a === "b") o.y = +(R.y + R.h - i.h).toFixed(2); if (a === "m") o.y = +(R.y + (R.h - i.h) / 2).toFixed(2); });
    draw(); });

  // drag and resize on the card
  let drag = null;
  // our own double-click: the card is redrawn on the first click, so the browser's dblclick doesn't always come
  let lastDown = null;
  $("tb2Board").addEventListener("pointerdown", e => { if (e.button !== 0 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.target.closest(".tb2-inedit") || e.target.closest("[data-h]")) { lastDown = null; return; }
    const g = e.target.closest && e.target.closest("#tb2Card [data-id]"), id = g ? g.dataset.id : "", now = Date.now();
    if (id && lastDown && lastDown.id === id && now - lastDown.t < 450 && Math.hypot(e.clientX - lastDown.x, e.clientY - lastDown.y) < 6) { lastDown = null; e.preventDefault(); e.stopImmediatePropagation(); setTimeout(() => editTextOnCard(id), 0); return; }
    lastDown = id ? { id, t: now, x: e.clientX, y: e.clientY } : null; }, true);
  $("tb2Board").addEventListener("pointerdown", e => { const svg = $("tb2Card"); if (!svg || e.button !== 0) return; const k = S; const h = e.target.closest("[data-h]"); const g = e.target.closest("[data-id]");
    const cap = () => { try { svg.setPointerCapture(e.pointerId); } catch (err) { /* old browsers */ } };
    if (h && h.dataset.h === "rot" && selIds.length === 1) { const o = byId(selIds[0]); if (!o || o.locked) return; e.stopPropagation(); const i = lastInfo[o.id] || o, c = toMm(e);
      drag = { mode: "rot", o, cx: i.x + i.w / 2, cy: i.y + i.h / 2, r0: o.rot || 0, a0: Math.atan2(c.y - (i.y + i.h / 2), c.x - (i.x + i.w / 2)), before: JSON.stringify(design), moved: false }; document.body.classList.add("tb2-dragging"); cap(); return; }
    if (h && selIds.length === 1) { const o = byId(selIds[0]); if (!o || o.locked) return; e.stopPropagation(); snap(); const i = lastInfo[o.id] || o;
      drag = { mode: "r", hk: h.dataset.h, o, sx: e.clientX, sy: e.clientY, x: o.x, y: o.y, w: o.w, h: o.h != null ? o.h : i.h, k }; document.body.classList.add("tb2-dragging"); cap(); return; }
    if (e.altKey) {   // Alt+click: pick the next object underneath (like CorelDRAW)
      const ids = [...new Set(document.elementsFromPoint(e.clientX, e.clientY).map(el => el.closest && el.closest("#tb2Card [data-id]")).filter(Boolean).map(x => x.dataset.id))].filter(id => { const q = byId(id); return q && !q.locked; });
      if (ids.length) { e.preventDefault(); e.stopPropagation(); setSel([ids[(ids.indexOf(selIds[0]) + 1) % ids.length]]); } return; }
    // empty part of the card or a locked object (like the background): drag a box to select (T1b.4); a click deselects
    const startMarq = () => { e.stopPropagation(); const c = toMm(e); marq = { x0: c.x, y0: c.y, x1: c.x, y1: c.y, add: e.shiftKey || e.ctrlKey || e.metaKey, on: false, sx: e.clientX, sy: e.clientY }; cap(); };
    if (!g) { startMarq(); return; }
    const id = g.dataset.id; const o = byId(id); if (!o) return;
    if (o.locked) { if (o.bg && !bgHinted) { bgHinted = true; toast("The background is locked: use the Background button below the card to unlock it, or pick a part in Layers"); } startMarq(); return; }
    e.stopPropagation();
    const grp = groupOf(id);   // a grouped object selects its whole group
    if (e.shiftKey || e.ctrlKey || e.metaKey) { setSel(selIds.includes(id) ? selIds.filter(x => !grp.includes(x)) : [...new Set(selIds.concat(grp))]); return; }   // Shift or Ctrl + click (T1b.5)
    if (!selIds.includes(id)) selIds = grp;
    const movable = selIds.map(byId).filter(q => q && q.x != null && !q.locked);
    if (o.locked || o.x == null) { draw(); return; }
    drag = { mode: "m", list: movable.map(q => ({ q, x: q.x, y: q.y })), sx: e.clientX, sy: e.clientY, k, moved: false, before: JSON.stringify(design) }; document.body.classList.add("tb2-dragging"); draw(); cap(); });
  window.addEventListener("pointermove", e => { if (marq) { const c = toMm(e); marq.x1 = c.x; marq.y1 = c.y; if (!marq.on && Math.hypot(e.clientX - marq.sx, e.clientY - marq.sy) > 4) marq.on = true; if (marq.on) redrawOverlays(); return; }
    if (drag && drag.mode === "rot") { const c = toMm(e), a = Math.atan2(c.y - drag.cy, c.x - drag.cx); let r = drag.r0 + (a - drag.a0) * 180 / Math.PI; if (e.shiftKey) r = Math.round(r / 15) * 15;
      r = ((r % 360) + 540) % 360 - 180; if (!drag.moved) { hist.push(drag.before); fut = []; markDirty(); drag.moved = true; } if (Math.abs(r) < .05) delete drag.o.rot; else drag.o.rot = +r.toFixed(1); redrawCardOnly(); return; }
    if (!drag) return; const dx = (e.clientX - drag.sx) / drag.k, dy = (e.clientY - drag.sy) / drag.k;
    if (drag.mode === "r") { const o = drag.o, hk = drag.hk, west = hk.includes("w"), north = hk.includes("n");
      const hx = hk.includes("e") || west, hy = (hk.includes("s") || north) && o.type !== "rows";
      let w = drag.w, h = drag.h;
      if (hx) w = Math.max(2, drag.w + (west ? -dx : dx));
      if (hy) h = Math.max(2, drag.h + (north ? -dy : dy));
      if (o.type === "qr") { const q = Math.max(hx ? w : 0, hy ? h : 0, 2); w = h = q; }
      else if (e.shiftKey && hx && hy && drag.w > 0 && drag.h > 0) { const k2 = Math.max(w / drag.w, h / drag.h); w = Math.max(2, drag.w * k2); h = Math.max(2, drag.h * k2); }   // Shift keeps proportions (T1b.3)
      o.w = +w.toFixed(1); if (o.type !== "rows") o.h = +h.toFixed(1);
      if (west) o.x = +(drag.x + drag.w - o.w).toFixed(1);
      if (north && o.type !== "rows") o.y = +(drag.y + drag.h - o.h).toFixed(1); }
    else { if (!drag.moved && Math.abs(dx) + Math.abs(dy) < .2) return; if (!drag.moved) { hist.push(drag.before); fut = []; markDirty(); } drag.moved = true;
      const sn = e.altKey ? { dx: 0, dy: 0 } : smartSnap(drag, dx, dy);   // Alt: no snapping
      drag.list.forEach(({ q, x, y }) => { q.x = +(x + dx + sn.dx).toFixed(2); q.y = +(y + dy + sn.dy).toFixed(2); }); }
    draw(); });
  window.addEventListener("pointerup", e => {
    if (marq) { const m = marq; marq = null; if (m.on) { const x0 = Math.min(m.x0, m.x1), x1 = Math.max(m.x0, m.x1), y0 = Math.min(m.y0, m.y1), y1 = Math.max(m.y0, m.y1);
        const inside = i => i.x >= x0 - .01 && i.y >= y0 - .01 && i.x + i.w <= x1 + .01 && i.y + i.h <= y1 + .01, touch = i => i.x < x1 && i.x + i.w > x0 && i.y < y1 && i.y + i.h > y0;
        const cand = objs().filter(o => !o.locked && !o.hidden && lastInfo[o.id] && !lastInfo[o.id].path);
        let got = cand.filter(o => inside(lastInfo[o.id])).map(o => o.id); if (!got.length) got = cand.filter(o => touch(lastInfo[o.id])).map(o => o.id);
        got = [...new Set(got.flatMap(id => groupOf(id)))]; setSel(m.add ? [...new Set(selIds.concat(got))] : got); }
      else if (!m.add) setSel([]); else redrawOverlays(); return; }
    if (drag) document.body.classList.remove("tb2-dragging"); if (guideState) { guideState = null; if (drag) draw(); } drag = null; });

  document.addEventListener("keydown", e => { const z = e.ctrlKey || e.metaKey;
    if (z && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); saveCopy(); return; }
    if (z && e.key.toLowerCase() === "s") { e.preventDefault(); save(); return; }
    if ([...document.querySelectorAll(".tb2-dlg")].some(d => !d.hidden)) return;
    if (/INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || "")) return;
    const k = e.key.toLowerCase(), code = e.code;
    if (e.key === "Escape") { if (!$("tb2Menu").hidden) closeMenu(); else if (!$("tb2Cp").hidden) closeCp(); else if (selIds.length) setSel([]); return; }
    if (z && e.altKey && k === "c" || z && e.altKey && code === "KeyC") { e.preventDefault(); copyStyle(); return; }
    if (z && e.altKey && (k === "v" || code === "KeyV")) { e.preventDefault(); pasteStyle(); return; }
    if (z && !e.altKey && k === "c") { if (selIds.length) { e.preventDefault(); copySel(false); } return; }
    if (z && !e.altKey && k === "x") { if (selIds.length) { e.preventDefault(); copySel(true); } return; }
    if (z && !e.altKey && k === "v") { e.preventDefault(); paste(); return; }
    if (z && k === "a") { e.preventDefault(); selectAll(); return; }
    if (z && k === "g") { e.preventDefault(); e.shiftKey ? ungroup() : group(); return; }
    if (z && !e.altKey && !e.shiftKey && (k === "u" || code === "KeyU")) { if (selIds.length) { e.preventDefault(); ungroup(); } return; }   // Ctrl+U ungroup (CorelDRAW, T1b.5)
    if (z && !e.altKey && !e.shiftKey && (k === "l" || code === "KeyL")) { if (selIds.length) { e.preventDefault(); lockToggle(); } return; }   // Ctrl+L lock / unlock (T1b.5)
    if (e.altKey && e.shiftKey && (k === "l" || code === "KeyL")) { e.preventDefault(); lockToggle(); return; }
    if (z && (code === "BracketRight" || code === "BracketLeft")) { e.preventDefault(); order(code === "BracketRight" ? (e.altKey || e.shiftKey ? "front" : "forward") : (e.altKey || e.shiftKey ? "back" : "backward")); return; }
    if (z && ["Home", "End", "PageUp", "PageDown"].includes(e.key) && selIds.length) { e.preventDefault(); order({ Home: "front", End: "back", PageUp: "forward", PageDown: "backward" }[e.key]); return; }
    if (z && e.key.toLowerCase() === "z") { e.preventDefault(); (e.shiftKey ? $("tb2Redo") : $("tb2Undo")).click(); return; }
    if (z && e.key.toLowerCase() === "y") { e.preventDefault(); $("tb2Redo").click(); return; }
    if (z && e.key.toLowerCase() === "d") { e.preventDefault(); dup(); return; }
    if (e.key === "Delete" || e.key === "Backspace") { if (selIds.length) { e.preventDefault(); del(); } return; }
    const stp = e.shiftKey ? 2 : .5, mv = { ArrowLeft: [-stp, 0], ArrowRight: [stp, 0], ArrowUp: [0, -stp], ArrowDown: [0, stp] }[e.key];
    if (mv && selIds.length) { e.preventDefault(); snap(); selIds.map(byId).forEach(o => { if (o && o.x != null && !o.locked) { o.x = +(o.x + mv[0]).toFixed(2); o.y = +(o.y + mv[1]).toFixed(2); } }); draw(); } });

  // quick toolbar
  $("tb2Quick").addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (!b || b.tagName === "SELECT") return; quickAct(b.dataset.q, b); });
  $("tb2Quick").addEventListener("change", e => { if (e.target.dataset.q === "font") { const o = byId(selIds[0]); if (!o) return; snap(); o.font = e.target.value; draw(); } });
  $("tb2Quick").addEventListener("pointerdown", e => e.stopPropagation());
  // right-click on the card or a layer: the object menu
  const under = e => [...new Set(document.elementsFromPoint(e.clientX, e.clientY).map(el => el.closest && el.closest("#tb2Card [data-id]")).filter(Boolean).map(x => x.dataset.id))].filter(id => byId(id));
  $("tb2Board").addEventListener("contextmenu", e => { e.preventDefault(); closeCp(); const u = under(e), id = u.find(x => !byId(x).locked) || u[0];
    if (id && !selIds.includes(id)) { selIds = groupOf(id); draw(); } else if (!id && selIds.length) { selIds = []; draw(); }
    openMenu(e.clientX, e.clientY, u); });
  $("tb2Layers").addEventListener("contextmenu", e => { const r = e.target.closest(".tb2-lay"); if (!r) return; e.preventDefault(); if (!selIds.includes(r.dataset.id)) { selIds = [r.dataset.id]; draw(); } openMenu(e.clientX, e.clientY); });
  $("tb2Menu").addEventListener("click", e => { const a = e.target.closest("[data-act]"), pk = e.target.closest("[data-pick]"); if (a && !a.disabled) menuAct(a.dataset.act); else if (pk) { closeMenu(); setSel([pk.dataset.pick]); } });
  $("tb2Menu").addEventListener("keydown", e => { const items = [...$("tb2Menu").querySelectorAll("button:not([disabled])")], i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]; if (n) n.focus(); } else if (e.key === "Escape") { e.preventDefault(); closeMenu(); } });
  document.addEventListener("pointerdown", e => { if (!$("tb2Menu").hidden && !e.target.closest("#tb2Menu")) closeMenu();
    if (!$("tb2Cp").hidden && !e.target.closest("#tb2Cp") && !e.target.closest("[data-cp]") && !e.target.closest("[data-dcol]")) closeCp(); }, true);
  window.addEventListener("resize", () => { closeMenu(); closeCp(); });
  // double-click a text on the card to type in it
  $("tb2Board").addEventListener("dblclick", e => { if (e.target.closest(".tb2-inedit")) return; const u = under(e).filter(id => !byId(id).locked); if (u.length) editTextOnCard(u[0]); });
  // Layers: drag to change the order, double-click the name to rename
  const lays = $("tb2Layers"); let dragId = null;
  lays.addEventListener("dragstart", e => { const r = e.target.closest(".tb2-lay"); if (!r) return; dragId = r.dataset.id; r.classList.add("is-drag"); try { e.dataTransfer.setData("text/plain", dragId); e.dataTransfer.effectAllowed = "move"; } catch (err) { /* old browsers */ } });
  lays.addEventListener("dragover", e => { const r = e.target.closest(".tb2-lay"); if (!r || !dragId) return; e.preventDefault(); const up = e.clientY < r.getBoundingClientRect().top + r.offsetHeight / 2;
    lays.querySelectorAll(".drop-above,.drop-below").forEach(x => x.classList.remove("drop-above", "drop-below")); if (r.dataset.id !== dragId) r.classList.add(up ? "drop-above" : "drop-below"); });
  lays.addEventListener("dragleave", e => { const r = e.target.closest(".tb2-lay"); if (r) r.classList.remove("drop-above", "drop-below"); });
  lays.addEventListener("drop", e => { const r = e.target.closest(".tb2-lay"); if (!r || !dragId) return; e.preventDefault(); const up = r.classList.contains("drop-above"); moveLayer(dragId, r.dataset.id, up); dragId = null; });
  lays.addEventListener("dragend", () => { dragId = null; lays.querySelectorAll(".is-drag,.drop-above,.drop-below").forEach(x => x.classList.remove("is-drag", "drop-above", "drop-below")); });
  lays.addEventListener("dblclick", e => { const n = e.target.closest(".tb2-layname"); if (!n) return; const id = n.closest(".tb2-lay").dataset.id, o = byId(id); if (!o) return;
    const inp = document.createElement("input"); inp.type = "text"; inp.maxLength = 300; inp.value = o.name || o.type; inp.className = "tb2-layedit"; inp.setAttribute("aria-label", "Layer name");
    n.replaceWith(inp); inp.focus(); inp.select(); let done = false;
    const fin = keep => { if (done) return; done = true; const v = inp.value.replace(/\s+/g, " ").trim().slice(0, 300); if (keep && v && v !== o.name) { snap(); o.name = v; } draw(); };
    inp.addEventListener("keydown", ev => { ev.stopPropagation(); if (ev.key === "Enter") fin(true); else if (ev.key === "Escape") fin(false); }); inp.addEventListener("blur", () => fin(true)); });
  // Shapes panel (T1b.4)
  $("tb2AddBox").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.addshape) { const t = shapeTiles()[+b.dataset.addshape]; if (t) placeNew([t[1]], { name: t[0] }); return; }
    if (b.dataset.addbg) { const hp = headerPresets(), i = +b.dataset.addbg.slice(1), top = b.dataset.addbg[0] === "h", pr = hp[i]; if (!pr) return;
      if (placeNew(top ? pr[1] : footerOf(pr[1]), { lock: true, back: true, name: (top ? "Top: " : "Bottom: ") + pr[0] })) toast(`Added locked at the back: ${top ? "Top" : "Bottom"} ${pr[0].toLowerCase()} (right-click → Unlock to change it)`); return; }
    if (b.dataset.addpat) { const n = (PATTERNS.find(x => x[0] === b.dataset.addpat) || [0, "Pattern"])[1];
      if (placeNew([{ type: "rect", x: 0, y: 0, w: design.w, h: design.h, r: 0, fill: `pat:${b.dataset.addpat}:@c1:.12` }], { lock: true, back: true, name: "Pattern: " + n })) toast(`Pattern added locked at the back. Change its colour in Colours, or unlock it to change it.`); return; }
    if (b.dataset.addspecial === "micro") { placeNew([{ type: "text", bind: "brand:name", repeat: true, upper: true, x: 2, y: design.h - 7, w: design.w - 4, h: 1.4, font: "Arimo", size: 1, weight: 600, color: "@c1", align: "l", op: .8 }], { name: "Micro-text line" }); return; }
    if (b.dataset.addspecial === "watermark") { const W = design.w; placeNew([{ type: "logo", x: +(W * .2).toFixed(2), y: +(design.h / 2 - W * .3).toFixed(2), w: +(W * .6).toFixed(2), h: +(W * .6).toFixed(2), op: .1 }], { lock: true, back: true, name: "Logo watermark" }); return; }
    if (b.dataset.addicon) { placeNew([{ type: "icon", kind: b.dataset.addicon, x: design.w / 2 - 2, y: 50, s: 4, color: "@c1" }], { name: (E.MEAN[b.dataset.addicon] || "Icon") + " icon" }); return; }
    if (b.dataset.picas) { picAs = b.dataset.picas; addPanel(); return; }
  });
  $("tb2AddBox").addEventListener("change", e => { if (e.target.id === "tb2PicFile" && e.target.files[0]) { const f = e.target.files[0]; e.target.value = ""; uploadPicture(f, $("tb2PicWhite") && $("tb2PicWhite").checked, picAs); } });
  // Design colours: change one colour everywhere
  $("tb2ColorsBox").addEventListener("click", async e => {
    const pal = e.target.closest("[data-pal]"), th = e.target.closest("[data-theme]"), pc = e.target.closest("[data-palc]");
    if (pal) { if (pal.dataset.pal === "school") setPalette(null, "Back to the school's own colours"); else if (!design.palette) { const P = pv(); setPalette({ c1: toHex6(P.c1), c2: toHex6(P.c2), c3: toHex6(P.c3) }, "Own colours: this design keeps them for every school"); } return; }
    if (th) { const t = E.THEMES[+th.dataset.theme]; setPalette(themePal(t), "Colours: " + t[0]); return; }
    if (e.target.closest("#tb2TryBtn")) return showTry();
    if (e.target.closest("#tb2PalLogo")) { const c = await logoColours(preview.logo); if (!c.length) return toast("No clear colours found in the logo");
      setPalette({ c1: c[0], c2: c[1] || E.shade(c[0], 45), c3: E.shade(c[0], -45) }, "Colours from the logo"); return; }
    if (pc) { const k = pc.dataset.palc; cpSnapped = false;
      openCp(pc, (design.palette || {})[k] || toHex6(pv()[k]), (v, live) => { const hex = toHex6(v), P = pv(); const np = Object.assign({ c1: toHex6(P.c1), c2: toHex6(P.c2), c3: toHex6(P.c3) }, design.palette || {}, { [k]: hex });
        if (!cpSnapped) { snap(); cpSnapped = true; } else markDirty(); design.palette = np; if (live) redrawCardOnly(); else { cpSnapped = false; draw(); } }, `Colour ${k.slice(1)} of this design`); return; }
    const r = e.target.closest("[data-dcol]"); if (!r) return; let cur = r.dataset.dcol;
    openCp(r, cur, (v, live) => { if (live) return; if (replaceColour(cur, v)) { cur = v; toast("Changed everywhere on the card"); } }, "Change this colour everywhere"); });

  $("tb2Save").onclick = () => save();
  $("tb2SaveMore").onclick = e => { const r = e.currentTarget.getBoundingClientRect(); const m = $("tb2Menu");
    const canRm = !!st.id && (!st.lib || isAdminLogin()) && !pinnedHere(st.id).length;
    const pin = printPin(), vNow = st.viewing || st.version, isPinned = !!(pin && pin.design_id === st.id && pin.version === vNow);
    const canPrint = !!st.id && !!previewCode && !st.lib && canSetPrint() && !isPinned;
    const prWhy = !canSetPrint() ? "Only admins, vendor owners and logins that manage schools" : !previewCode ? "Pick a school first (Change school)" : st.lib ? "Use this design to make the school's own copy first" : !st.id ? "Save the design first" : isPinned ? "The school already prints with this version" : "";
    m.innerHTML = `<button type="button" role="menuitem" data-act="savecopy"><span>Save a copy</span><kbd>Ctrl+Shift+S</kbd></button>` +
      `<button type="button" role="menuitem" data-act="discard"${st.dirty || !st.id ? "" : " disabled"}><span>${st.id ? "Discard changes…" : "Discard this new design…"}</span></button>` +
      `<button type="button" role="menuitem" data-act="useprint"${canPrint ? "" : " disabled"} title="${esc(prWhy || "The school prints its cards with this design and version")}"><span>${previewCode ? `Use for printing at ${esc(preview.name)}…` : "Use for printing…"}</span></button>` +
      `<button type="button" role="menuitem" data-act="rmdesign"${canRm ? "" : " disabled"} title="${!st.id ? "Not saved yet" : pinnedHere(st.id).length ? "Used for printing at this school: set another design there first" : canRm ? "Moves it to Removed designs" : "Library designs: admin only"}"><span>Remove design…</span></button>`; m.hidden = false;
    m.style.left = Math.max(4, Math.min(r.right - 220, innerWidth - 230)) + "px"; m.style.top = (r.bottom + 4) + "px"; const b = m.querySelector("button"); if (b) b.focus(); };
  $("tb2New").onclick = () => showStart(2);
  $("tb2Discard").onclick = () => discardChanges();
  $("tb2Open").onclick = () => showOpen();
  $("tb2Versions").onclick = () => showVersions();
  $("tb2OpenSearch").oninput = () => renderOpenList();
  $("tb2OpenRemoved").onchange = () => loadOpenList();
  window.addEventListener("beforeunload", e => { if (st.dirty) { saveDraft(); e.preventDefault(); e.returnValue = ""; } });
  window.addEventListener("resize", fitHeight);
  // only a real change of the work area re-lays the card (tiny 1px jitters made the card shake)
  let lastBench = "";
  if (typeof ResizeObserver === "function") new ResizeObserver(() => { const b = $("tb2Bench"), k = Math.round(b.clientWidth / 2) + "x" + Math.round(b.clientHeight / 2); if (k === lastBench) return; lastBench = k; layout(); }).observe($("tb2Bench"));
}

function fitHeight() {
  const ws = document.querySelector(".tb2-ws"); if (!ws) return;
  const top = ws.getBoundingClientRect().top + (window.scrollY || 0);
  const foot = document.querySelector(".tb2-foot"); if (foot) ws.style.setProperty("--tb2-foot-h", foot.offsetHeight + "px");
  ws.style.setProperty("--tb2-h", Math.max(420, Math.round((window.innerHeight || 800) - Math.min(top, 220) - 4)) + "px");
}

/* ---------- T1c.1: the design (and version) each school prints with ---------- */
const CTL = { student: "Student", staff: "Staff", management: "Management" };
function canSetPrint() {   // admin, vendor owner, logins that manage schools (the server checks again)
  try { if (String(sessionStorage.getItem("role") || "").toLowerCase() === "admin") return true;
    const p = JSON.parse(sessionStorage.getItem("permissions") || "[]"); return Array.isArray(p) && (p.includes("schools") || p.includes("own_schools")); } catch (e) { return false; }
}
function printPin(ct, code) { const b = brandCache[code || previewCode]; const pd = b && b.print_designs; return (pd && pd[ct || kind()]) || null; }
function pinnedHere(id) { return ["student", "staff", "management"].filter(ct => { const p = printPin(ct); return p && p.design_id === id; }); }
function printBadge(id) { const cts = previewCode ? pinnedHere(id) : []; return cts.length ? `<small class="tb2-prbadge">★ Printing · ${cts.map(ct => `${CTL[ct]} v${printPin(ct).version}`).join(", ")}</small>` : ""; }
async function usePrint() {
  if (!st.id || !previewCode || st.lib || !canSetPrint()) return;
  if (st.dirty) return tell("Save first", "This design has changes that aren't saved. Save it first, then choose it for printing.");
  const v = st.viewing || st.version, ct = kind(), pin = printPin(ct);
  if (pin && pin.design_id === st.id && pin.version === v) return;
  let oldD = null, oldName = "";
  if (pin) {
    let r = null; try { r = await apiGet({ action: "getDesignV2", design_id: pin.design_id, version: pin.version }); } catch (e) { r = null; }
    if (r && !r.error && r.design) { try { oldD = JSON.parse(r.design); } catch (e) { oldD = null; } oldName = `${r.name} · version ${pin.version}`; }
    else oldName = `version ${pin.version}`;
  }
  const smp = samples[sIdx] || samples[0];
  const pic = (d, k) => { const s = pvFor(d), two = preview.sides !== 1 && d.back && d.back.length > 1, px = d.w > d.h ? 210 : 140;
    return E.cardSVG({ w: d.w, h: d.h, objs: d.front }, s, smp, px, k + "f") + (two ? E.cardSVG({ w: d.w, h: d.h, objs: d.back }, s, smp, px, k + "b") : ""); };
  $("tb2PrintTitle").textContent = pin ? "Change the design used for printing?" : "Use for printing?";
  $("tb2PrintText").textContent = `${preview.name} will print its ${CTL[ct]} cards with "${st.name}", version ${v}. Saving this design later doesn't change that.`;
  $("tb2PrintOld").innerHTML = oldD ? pic(oldD, "pro") : `<p class="tb2-hint">${pin ? "This version can't be shown." : "No design is set yet: cards can't be printed."}</p>`;
  $("tb2PrintOldCap").textContent = pin ? "Prints now: " + oldName : "Prints now: nothing";
  $("tb2PrintNew").innerHTML = pic(design, "prn");
  $("tb2PrintNewCap").textContent = `Will print: ${st.name} · version ${v}`;
  const ok = await new Promise(res => {
    const done = x => { closeDlg("tb2PrintDlg"); res(x); };
    $("tb2PrintOk").onclick = () => done(true); $("tb2PrintCancel").onclick = () => done(false);
    $("tb2PrintDlg").onkeydown = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); done(false); } };
    openDlg("tb2PrintDlg"); setTimeout(() => { try { $("tb2PrintOk").focus(); } catch (e) { /* ignore */ } }, 0);
  });
  if (!ok) return;
  const tok = busy("Setting the design for printing…");
  let r; try { r = await apiPost({ action: "setPrintDesignV2", school: previewCode, card_type: ct, design_id: st.id, version: v }); } catch (e) { r = { error: NET_ERR }; }
  busyDone(tok);
  if (!r || r.error || r.auth_error) return failRetry("Not set for printing", (r && (r.error || r.message)) || NET_ERR, usePrint);
  const b = brandCache[previewCode]; if (b) b.print_designs = Object.assign({}, b.print_designs || {}, { [ct]: { design_id: st.id, version: v } });
  fillHead(); toast(`${preview.name} now prints ${CTL[ct]} cards with ${st.name}, version ${v}`, "success");
}
/* ---------- design in / out ---------- */
function fillHead() {
  $("tb2Name").value = st.name; $("tb2CardType").value = st.cardType;
  $("tb2Name").placeholder = st.basedOn ? `Name this design (based on ${st.basedOn})` : "Name this design"; $("tb2Name").title = st.basedOn ? "Based on: " + st.basedOn : "";
  schoolBox();
  const uf = $("tb2UseFor"); uf.value = st.useFor; const all = uf.querySelector('[value="all"]'); if (all) all.disabled = isSchoolLogin();
  uf.disabled = !!st.lib || !previewCode;   // L1: a library design is for all schools; L1.2: made-up mode makes designs for all schools only
  $("tb2Versions").disabled = !st.id;
  banner();
  showStatus();
}
function banner() {   // the note above the card: older version / library design / what the school prints with (T1c.1)
  const ban = $("tb2Banner"); if (!ban) return;
  if (st.viewing) { ban.hidden = false; ban.innerHTML = `You're looking at version ${st.viewing}. Saving makes it the newest version (${st.version + 1}). <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="tb2BackNewest">Back to the newest</button>`; $("tb2BackNewest").onclick = () => openDesign(st.id); }
  else if (st.lib) { ban.hidden = false; ban.textContent = "Madhur library design: once saved, every vendor sees your changes in the library (their own copies stay as they are)."; }
  else if (st.id && previewCode && printPin() && printPin().design_id === st.id) {   // T1c.1
    const pin = printPin(); ban.hidden = false;
    if (pin.version === st.version) ban.textContent = `★ ${preview.name} prints ${CTL[kind()]} cards with this design (version ${pin.version}).`;
    else { ban.innerHTML = `★ ${esc(preview.name)} prints ${CTL[kind()]} cards with version ${pin.version} of this design; this is version ${st.version}. Saving doesn't change what prints.` +
      (canSetPrint() ? ` <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="tb2BanUse">Use version ${st.version} for printing</button>` : "");
      const bu = $("tb2BanUse"); if (bu) bu.onclick = () => usePrint(); }
  }
  else ban.hidden = true;
}
function loadInto(d, meta) {
  design = d; side = "front"; selIds = []; hist = []; fut = []; sIdx = firstReal();
  Object.assign(st, { id: "", version: 0, viewing: 0, name: "", cardType: "student", school: "", dirty: false, copiedFrom: "", lib: false, basedOn: "" }, meta || {});
  st.useFor = st.school || (isSchoolLogin() || (!st.id && previewCode)) ? "school" : "all";
  document.querySelectorAll("[data-side]").forEach(x => x.setAttribute("aria-pressed", x.dataset.side === "front"));
  fillHead(); samplesBar(); draw();
}
function isSchoolLogin() { try { return String(sessionStorage.getItem("role") || "").toLowerCase() === "school"; } catch (e) { return false; } }
function firstReal() { const n = (kind() === "student" ? E.SAMPLES : E.SAMPLES_STAFF).length; return realSamples && realSamples.code === previewCode && realSamples.ct === kind() ? n : 0; }
function rememberSchool(code) { try { localStorage.setItem("tb2_school", code || ""); } catch (e) { /* ignore */ } }
function lastSchool() { try { return localStorage.getItem("tb2_school") || ""; } catch (e) { return ""; } }
function findSchool(code) { code = String(code || "").toLowerCase(); return code ? st.schools.find(x => x.code.toLowerCase() === code) : null; }
function setUrl() { try { const u = new URL(location.href); if (st.id) u.searchParams.set("design", st.id); else u.searchParams.delete("design"); history.replaceState(null, "", u.pathname + u.search); } catch (e) { /* ignore */ } }

async function offerDraft(id) {
  const dr = readDraft(id); if (!dr) return;
  if (id && dr.base === st.version && JSON.stringify(dr.design) === JSON.stringify(design) && dr.name === st.name) { clearDraft(id); return; }
  const when = new Date(dr.at).toLocaleString();
  const older = id && dr.base < st.version ? ` It was made on version ${dr.base}; the newest saved version is ${st.version}.` : "";
  const v = await ask("Unsaved changes found", `This computer has changes that were not saved (${when}).${older} Bring them back?`,
    [{ label: "Throw them away", value: "drop" }, { label: "Bring them back", value: "use", primary: true }]);
  if (v === "use") { design = dr.design; st.name = dr.name || st.name; st.cardType = dr.cardType || st.cardType; st.school = dr.school || ""; st.useFor = st.school ? "school" : "all"; hist = []; fut = []; selIds = [];
    const sc = findSchool(st.school); if (sc && sc.code !== previewCode) await choosePreview("s:" + sc.code); fillHead(); markDirty(); draw();
    const lost = lostPics(); if (lost.length) await tell("Pictures not kept", lostText(lost.length)); }
  else clearDraft(id);
}

async function openDesign(id, version) {
  setStatus("Opening…"); const lt = loading("Opening the design…");
  let res; try { res = await apiGet({ action: "getDesignV2", design_id: id, version: version || "" }); } catch (e) { res = { error: NET_ERR }; }
  loadingDone(lt);
  if (!res || res.error) { showStatus(); if (res && res.error && !/not found/i.test(res.error)) return failRetry("Couldn't open the design", res.error, () => openDesign(id, version)).then(x => !!x);
    if (!res) return failRetry("Couldn't open the design", NET_ERR, () => openDesign(id, version)).then(x => !!x);
    await tell("Couldn't open the design", res.error); return false; }
  let d = null; try { d = JSON.parse(res.design); } catch (e) { d = null; }
  const bad = d ? E.validate(d) : "The design could not be read.";
  if (bad) { showStatus(); await tell("Couldn't open the design", bad); return false; }
  loadInto(d, { id: res.design_id, version: res.version, viewing: res.viewing_version !== res.version ? res.viewing_version : 0, name: res.name, cardType: res.card_type || "student", school: res.owner_school || "", lib: res.library === "madhur" });
  // a school's own design opens with that school; a design for all schools keeps the school already picked
  const own = findSchool(st.school);
  if (own && own.code !== previewCode) await choosePreview("s:" + own.code); else refreshPreview();
  sIdx = firstReal(); setSamples(); draw();
  setUrl();
  if (!st.viewing) await offerDraft(st.id);
  return true;
}

// The card fonts, inlined, so the small picture saved with a design looks like the card (a picture made from
// an SVG can't use the page's web fonts). Fetched once per visit; without them the picture uses look-alike fonts.
// I2a: the fonts this design uses, with the files inside (kept per font by the engine)
async function cardFontCss() { try { return await E.fontCssInline(E.fontsUsed(design)); } catch (e) { return ""; } }
async function makeThumb() {
  const fonts = await Promise.race([cardFontCss(), new Promise(r => setTimeout(() => r(""), 2500))]);
  return await new Promise(resolve => {
    let done = false; const fin = v => { if (!done) { done = true; resolve(v); } };
    try {
      // pictures from other websites can't be used inside the small picture, so the logo / signature / photo stand-ins are used
      const r = E.render({ w: design.w, h: design.h, objs: design.front }, Object.assign({}, pv(), { logo: "", signUrl: "", sign: true }), (kind() === "student" ? E.SAMPLES : E.SAMPLES_STAFF)[0], { k: "th" });
      const W = 216, H = Math.round(W * design.h / design.w);
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${design.w} ${design.h}" width="${W}" height="${H}"><style>${fonts}</style><rect width="${design.w}" height="${design.h}" fill="#fff"/>${r.svg}</svg>`;
      const img = new Image();
      img.onload = () => { try { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"); x.drawImage(img, 0, 0); let u = c.toDataURL("image/jpeg", .75); if (u.length > 38000) u = c.toDataURL("image/jpeg", .5); fin(/^data:image\/jpeg;base64,/.test(u) && u.length <= 38000 ? u : ""); } catch (e) { fin(""); } };
      img.onerror = () => fin("");
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      setTimeout(() => fin(""), 3000);
    } catch (e) { fin(""); }
  });
}

async function save() {
  if (st.saving) return;
  const bad = E.validate(design);
  if (bad) { await tell("Not saved", "Something in this design isn't right: " + bad); return; }
  const lost = lostPics(); if (lost.length) { await tell("Not saved", lostText(lost.length)); return; }   // I2c
  if (!st.name.trim()) {   // L1.2: no design without a name
    const nm = await askName({ text: nameHint() }); if (!nm) return;
    st.name = nm; $("tb2Name").value = nm;
  }
  if (pendIn().length) {   // I2c: the imported pictures go up only now
    st.saving = true; $("tb2Save").disabled = true; const err = await uploadPend(); st.saving = false; $("tb2Save").disabled = false;
    if (err) { await failRetry("Not saved", `A picture could not be uploaded: ${err} Nothing was saved. The pictures uploaded so far are kept, so Try again carries on.`, save); return; }
  }
  st.saving = true; showStatus(); $("tb2Save").disabled = true; $("tb2Save").classList.add("is-busy"); const btok = busy("Saving the design…");
  const sent = JSON.stringify(design), sentName = st.name;
  const thumb = await makeThumb();
  st.school = !st.lib && (st.useFor === "school" || isSchoolLogin()) ? previewCode : "";
  if (st.useFor === "school" && !st.school) { st.saving = false; showStatus(); $("tb2Save").disabled = false; await tell("Not saved", "Use Change school to pick the school, or set For to All my schools."); return; }
  const body = { action: "saveDesignV2", design: sent, name: st.name.trim(), card_type: st.cardType, owner_school: st.school, thumb };
  if (st.id) { body.design_id = st.id; body.base_version = st.version; }
  else if (st.copiedFrom) body.copied_from = st.copiedFrom;   // L1: a copy remembers the library design it came from
  if (st.lib) body.owner_school = "";
  let res; try { res = await apiPost(body); } catch (e) { res = { error: NET_ERR + " Your changes are kept on this computer." }; }
  st.saving = false; $("tb2Save").disabled = false; $("tb2Save").classList.remove("is-busy"); busyDone(btok);
  if (!res || res.error) {
    saveDraft(); setStatus("Not saved", "bad");
    if (res && (res.dup_name || res.need_name)) {   // L1.2: the name is used already (or missing): ask again and save
      const nm = await askName({ value: st.name, error: res.error, text: nameHint() });
      if (!nm) { showStatus(); return; }
      st.name = nm; $("tb2Name").value = nm; return save();
    }
    if (res && res.conflict) {
      const v = await ask("Someone else saved this design", res.error, [{ label: "Keep working here", value: "stay" }, { label: "Open the newest version", value: "open", primary: true }]);
      if (v === "open") { st.dirty = false; await openDesign(st.id); }
      else showStatus();
    } else await failRetry("Not saved", ((res && res.error) || NET_ERR) + " Your changes are kept on this computer.", save);
    return;
  }
  const oldKey = st.id;
  clearTimeout(draftTimer);
  st.id = res.design_id; st.version = res.version; st.viewing = 0;
  clearDraft(oldKey); clearDraft(st.id);
  st.dirty = JSON.stringify(design) !== sent || st.name !== sentName;
  if (st.dirty) saveDraft();
  st.basedOn = ""; fillHead(); setUrl();
  toast(`Saved as version ${res.version}`, "success");
  // Option A (T1b.5): the school's details changed here (or matches guessed for it) are saved for the school with the design
  if (previewCode && brandCache[previewCode] && brandCache[previewCode].can_edit && (brandDirty || (preview.real && JSON.stringify(preview.map) !== JSON.stringify(savedMap())))) await saveBrand();
}

const idBind = () => kind() === "staff" ? "staff_id" : "student_id";
function withIdMark() { if (!design.front.some(o => o.name === "ID mark" || (o.type === "text" && o.bind === idBind()))) { const keep = side; side = "front"; addIdMark(true); side = keep; draw(); } }
// a blank card of any size (landscape CR80 = 86 × 54 mm)
function blankSized(w, h) { const d = E.starter("blank"); d.w = w; d.h = h; d.front.concat(d.back).forEach(o => { if (o.type === "rect" && o.x === 0 && o.y === 0) { o.w = w; o.h = h; } }); return d; }
/* ---------- Save a copy (T1b.3): the current design (with any unsaved changes) becomes a new design; the original stays as it was saved ---------- */
async function saveCopy() {
  if (st.saving) return;
  const keep = { id: st.id, version: st.version, viewing: st.viewing, name: st.name, basedOn: st.basedOn, dirty: st.dirty };
  const nm = await askName({ title: "Save a copy", ok: "Save copy", text: `A new design made from "${st.name.trim() || st.basedOn || "this design"}"; the original stays as it is. Give the copy its own name.` });
  if (!nm) return;
  st.id = ""; st.version = 0; st.viewing = 0; st.basedOn = keep.name || keep.basedOn; st.name = nm; $("tb2Name").value = nm; st.dirty = true;
  await save();
  if (!st.id) { Object.assign(st, keep); $("tb2Name").value = st.name; fillHead(); return; }   // not saved: back to the original
  if (keep.id) clearDraft(keep.id);
  toast(`Saved as a new design: ${st.name}`, "success");
}
/* ---------- Start: pick the school, then a design shown with that school's own details (T1b.1) ---------- */
async function showStart(step) {
  if (!(await okToLeave())) return;
  if (step === 2 && !previewCode && st.schools.length) step = 1;
  openDlg("tb2StartDlg");
  if (step === 1 || (!previewCode && st.schools.length && step !== 2)) return startStep1();
  return startStep2();
}
// step 1: the same Select School drop-down as Add records (T1b.2), the last school used already picked
function startStep1() {
  $("tb2StartSchool").hidden = false; $("tb2StartDesign").hidden = true; $("tb2Step1").className = "on"; $("tb2Step2").className = "";
  const last = (previewCode || lastSchool()).toLowerCase(), sel = $("tb2SchoolPick"), go = $("tb2SchoolGo"), note = $("tb2PickNote");
  const rows = st.schools.slice().sort((a, b) => a.name.localeCompare(b.name));
  if (st.schoolsErr) {
    sel.innerHTML = `<option value="">Schools not loaded</option>`; sel.disabled = true; go.disabled = false; go.textContent = "Try again";
    note.textContent = "Your schools could not be loaded. " + st.schoolsErr;
    go.onclick = async () => { go.disabled = true; go.textContent = "Loading…"; sel.innerHTML = `<option value="">Loading schools…</option>`; await loadSchools(); startStep1(); };
  } else {
    sel.disabled = !rows.length; go.textContent = "Continue";
    sel.innerHTML = `<option value="">${rows.length ? "Select school" : "No schools for this login"}</option>` + rows.map(x => `<option value="${esc(x.code)}">${esc(x.name)}${x.code.toLowerCase() === last ? " (last used)" : ""}</option>`).join("");
    const lastRow = rows.find(x => x.code.toLowerCase() === last); sel.value = lastRow ? lastRow.code : "";
    note.textContent = rows.length ? "The card is then shown with this school's own name, logo, colours and students." : "";
    go.disabled = !sel.value;
    sel.onchange = () => { go.disabled = !sel.value; };
    sel.onkeydown = e => { if (e.key === "Enter" && sel.value) { e.preventDefault(); go.click(); } };
    go.onclick = async () => { if (!sel.value) return; go.disabled = true; go.textContent = "Loading…"; rememberSchool(sel.value); await choosePreview("s:" + sel.value); go.textContent = "Continue"; go.disabled = false; startStep2(); };
  }
  $("tb2NoSchool").onclick = async () => { await choosePreview("m:0"); startStep2(); };
  setTimeout(() => { try { (sel.disabled ? go : sel).focus(); } catch (e) { /* ignore */ } }, 30);
}
async function startStep2() {
  $("tb2StartSchool").hidden = true; $("tb2StartDesign").hidden = false; $("tb2Step1").className = ""; $("tb2Step2").className = "on";
  $("tb2StartSchoolName").textContent = previewCode ? preview.name : "Without a school (made-up details)";
  $("tb2ChangeSchool").hidden = !st.schools.length; $("tb2ChangeSchool").onclick = () => startStep1();
  const code = previewCode, gal = $("tb2StartGal"), smp = samples[firstReal()] || samples[0];
  const TYPE = { student: "", staff: " · Staff", management: " · Management" };
  $("tb2StartNote").textContent = code ? `Every design below is shown with ${preview.name}'s own logo, colours${smp && smp.real ? " and a real student" : ""}.` : "Designs are shown with made-up details.";
  const tile = (key, d, name, sub) => `<button type="button" class="tb2-tile" ${key}><span class="tb2-thumb">${E.cardSVG({ w: d.w, h: d.h, objs: d.front }, pvFor(d), smp, 150, "st" + Math.random().toString(36).slice(2, 7))}</span><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
  const land = blankSized(86, 54);
  const starters = `<h3 class="tb2-galhead">Starting designs</h3><div class="tb2-gal">${E.STARTERS.map(([k, name]) => tile(`data-k="${k}"`, E.starter(k), name)).join("")}` +
    tile(`data-k="blank_l"`, land, "Blank card · landscape", "86 × 54 mm") +
    `<button type="button" class="tb2-tile tb2-imptile" data-k="pdf"><span class="tb2-thumb tb2-impic" aria-hidden="true">${ic("file-plus")}</span><b>Import from a PDF or SVG</b><small>A card made in CorelDRAW, Illustrator, Inkscape, Canva… · laptop or desktop</small></button>` +
    `<div class="tb2-tile tb2-custom"><b>Custom size</b><small>Width × height in mm (20-250)</small><div class="tb2-g2"><label class="tb2-lab">Width<input type="number" id="tb2CW" min="20" max="250" step="0.1" value="54"></label><label class="tb2-lab">Height<input type="number" id="tb2CH" min="20" max="250" step="0.1" value="86"></label></div><button type="button" class="tb2-btn" data-k="custom">Start</button></div></div>`;
  const shimmer = `<h3 class="tb2-galhead">Your designs</h3><p class="tb2-hint tb2-loadnote"><span class="tb2-spin" aria-hidden="true"></span> Loading designs…</p><div class="tb2-gal">${'<span class="tb2-tile tb2-shimmer" aria-hidden="true"><span class="tb2-thumb"></span><b></b></span>'.repeat(3)}</div>`;
  gal.innerHTML = (code ? shimmer : "") + starters;
  let res = null;
  if (code) { try { res = await apiGet({ action: "listDesignsV2", school: code, full: 1 }); } catch (e) { res = null; } }
  if (previewCode !== code || $("tb2StartDlg").hidden) return;
  if (code && (!res || res.error || res.auth_error)) {
    gal.innerHTML = `<p class="tb2-hint tb2-err">Your designs could not be loaded. ${esc((res && (res.error || res.message)) || NET_ERR)} <button type="button" class="tb2-btn" id="tb2GalRetry">Try again</button></p>` + starters;
    $("tb2GalRetry").onclick = () => startStep2(); return; }
  const mine = [], all = [];
  ((res && res.designs) || []).forEach(x => { let d = null; try { d = x.design ? JSON.parse(x.design) : null; } catch (e) { d = null; } if (d && E.validate(d)) d = null;
    const t0 = d ? tile(`data-id="${esc(x.design_id)}"`, d, x.name || "Untitled design", "Version " + x.version + (TYPE[x.card_type] || ""))
                : `<button type="button" class="tb2-tile" data-id="${esc(x.design_id)}"><span class="tb2-thumb">${E.imgOk(x.thumb) || /^data:image\/jpeg;base64,/.test(x.thumb || "") ? `<img src="${esc(x.thumb)}" alt="">` : ""}</span><b>${esc(x.name || "Untitled design")}</b><small>Version ${esc(x.version)}</small></button>`;
    const t = t0.replace(/<\/b>/, "</b>" + printBadge(x.design_id));   // T1c.1: ★ Printing badge
    (x.owner_school ? mine : all).push(t); });
  gal.innerHTML = (mine.length ? `<h3 class="tb2-galhead">This school's designs</h3><div class="tb2-gal">${mine.join("")}</div>` : "") +
    `<div id="tb2LibBox">${libLoadingHtml()}</div>` +
    (all.length ? `<h3 class="tb2-galhead">Designs for all schools</h3><div class="tb2-gal">${all.join("")}</div>` : "") + starters;
  libSection(code, smp);
  gal.onclick = async e => {
    // L1: Madhur library — use a design (your own copy), filter by category, admin: edit the original / add designs
    const lc = e.target.closest("[data-libcat]");
    if (lc) { libCat = lc.dataset.libcat; libFilter(); return; }
    const lk = e.target.closest("[data-libcol]");
    if (lk) { libCol = lk.dataset.libcol === "school" ? "school" : "own"; try { localStorage.setItem("tb2_libcol", libCol); } catch (er) { /* ignore */ } libSection(code, smp); return; }
    const lu = e.target.closest("[data-lib]"); if (lu) { useLib(lu.dataset.lib); return; }
    const le = e.target.closest("[data-libedit]"); if (le) { closeDlg("tb2StartDlg"); await openDesign(le.dataset.libedit); return; }
    if (e.target.closest("#tb2LibImport")) { await importLib(); return; }
    if (e.target.closest("#tb2LibRetry")) { libCache = null; libSection(code, smp); return; }
    if (e.target.closest(".tb2-libtile") || e.target.closest("#tb2LibBox")) return;
    const cs = e.target.closest('[data-k="custom"]');
    if (cs) { const w = +$("tb2CW").value, h = +$("tb2CH").value; if (!(w >= 20 && w <= 250 && h >= 20 && h <= 250)) return toast("Width and height: 20 to 250 mm", "error");
      closeDlg("tb2StartDlg"); clearDraft(""); loadInto(blankSized(+w.toFixed(1), +h.toFixed(1)), { school: "", cardType: st.cardType }); refreshPreview(); setUrl(); withIdMark(); return; }
    if (e.target.closest(".tb2-custom")) return;
    const b = e.target.closest(".tb2-tile"); if (!b) return; closeDlg("tb2StartDlg");   // (the card pictures have data-id too)
    if (b.dataset.k === "pdf") { importPdf(); return; }   // I2b
    if (b.dataset.k === "blank_l") { clearDraft(""); loadInto(blankSized(86, 54), { school: "", cardType: st.cardType }); refreshPreview(); setUrl(); withIdMark(); return; }
    if (b.dataset.id) { await openDesign(b.dataset.id); return; }
    // a new design from a starting design gets the ID mark straight away (placed after the first drawing)
    const sn = (E.STARTERS.find(x => x[0] === b.dataset.k) || [])[1] || "";
    clearDraft(""); loadInto(E.starter(b.dataset.k), { school: "", cardType: st.cardType, basedOn: sn }); refreshPreview(); setUrl(); withIdMark(); };
}
/* ---------- Madhur library (L1): designs every vendor can use; using one makes your own copy ---------- */
let libCache = null, libCat = "", libCol = (() => { try { return localStorage.getItem("tb2_libcol") === "school" ? "school" : "own"; } catch (e) { return "own"; } })();
const LIB_CATS = ["Classic", "Modern", "Minimal", "Formal", "Kids", "Hindi / bilingual", "Staff", "Landscape"];
const isAdminLogin = () => { try { return String(sessionStorage.getItem("role") || "").toLowerCase() === "admin"; } catch (e) { return false; } };
const libLoadingHtml = () => `<h3 class="tb2-galhead">Madhur library</h3><p class="tb2-hint tb2-loadnote"><span class="tb2-spin" aria-hidden="true"></span> Loading the library…</p>`;
async function loadLib() {
  if (libCache) return libCache;
  let r; try { r = await apiGet({ action: "listDesignsV2", lib: 1 }); } catch (e) { r = null; }
  if (!r || r.error || r.auth_error) return { error: (r && (r.error || r.message)) || NET_ERR };
  libCache = (r.designs || []).map(x => { let d = null; try { d = JSON.parse(x.design); } catch (e) { d = null; } if (d && E.validate(d)) d = null; return d ? Object.assign({}, x, { d }) : null; }).filter(Boolean);
  return libCache;
}
function libTile(x, smp) {
  const d = x.d, k = "lb" + x.design_id.replace(/\W/g, ""), land = d.w > d.h, two = preview.sides !== 1 && d.back.length > 1;
  const one = (objs, tag, px) => E.cardSVG({ w: d.w, h: d.h, objs }, libCol === "school" ? preview : pvFor(d), smp, px, k + tag);
  const px = two ? (land ? 150 : 96) : (land ? 170 : 120);
  const pics = one(d.front, "f", px) + (two ? one(d.back, "b", px) : "");
  return `<div class="tb2-tile tb2-libtile" data-cat="${esc(x.category)}"><button type="button" class="tb2-libuse${two ? " is-two" : ""}${land ? " is-land" : ""}" data-lib="${esc(x.design_id)}" aria-label="Use ${esc(x.name)}">${pics}</button>` +
    `<b>${esc(x.name)}</b><small>${esc(x.category)}${two ? " · front + back" : ""}</small>` +
    `<span class="tb2-row"><button type="button" class="md-btn md-btn--primary md-btn--sm" data-lib="${esc(x.design_id)}">Use this design</button>${isAdminLogin() ? `<button type="button" class="md-btn md-btn--secondary md-btn--sm" data-libedit="${esc(x.design_id)}" title="Change the library design itself (admin)">Edit original</button>` : ""}</span></div>`;
}
async function libSection(code, smp) {
  const box = $("tb2LibBox"); if (!box) return;
  const L = await loadLib();
  if (previewCode !== code || $("tb2StartDlg").hidden || !$("tb2LibBox")) return;
  const admin = isAdminLogin(), imp = admin ? `<p class="tb2-hint tb2-libadmin">Admin: <button type="button" class="md-btn md-btn--secondary md-btn--sm" id="tb2LibImport">${L.length ? "Update the library from this version" : "Add the Madhur designs to the library"}</button></p>` : "";
  if (L.error) { box.innerHTML = `<h3 class="tb2-galhead">Madhur library</h3><p class="tb2-hint tb2-err">The library could not be loaded. ${esc(L.error)} <button type="button" class="tb2-btn" id="tb2LibRetry">Try again</button></p>`; return; }
  if (!L.length) { box.innerHTML = admin ? `<h3 class="tb2-galhead">Madhur library</h3><p class="tb2-hint">The library is empty.</p>${imp}` : ""; return; }
  const cats = LIB_CATS.filter(c => L.some(x => x.category === c));
  if (libCat && !cats.includes(libCat)) libCat = "";
  box.innerHTML = `<h3 class="tb2-galhead">Madhur library <small class="tb2-libcount">${L.length} designs · using one makes your own copy</small></h3>` +
    `<div class="tb2-libbar"><span class="tb2-hint">Colours</span><div class="tb2-seg tb2-libcol" role="group" aria-label="Library colours"><button type="button" data-libcol="own" aria-pressed="${libCol === "own"}">As designed</button><button type="button" data-libcol="school" aria-pressed="${libCol === "school"}">${previewCode ? "School colours" : "Made-up school colours"}</button></div></div>` +
    `<div class="tb2-chips" role="group" aria-label="Library categories">${[["", "All"]].concat(cats.map(c => [c, c])).map(([v, l]) => `<button type="button" class="tb2-chip" data-libcat="${esc(v)}" aria-pressed="${libCat === v}">${esc(l)}</button>`).join("")}</div>` +
    `<div class="tb2-gal tb2-libgal">${L.map(x => libTile(x, smp)).join("")}</div>` + imp;
  libFilter();
}
function libFilter() {
  document.querySelectorAll("#tb2LibBox [data-libcat]").forEach(b => b.setAttribute("aria-pressed", b.dataset.libcat === libCat));
  document.querySelectorAll("#tb2LibBox .tb2-libtile").forEach(t => { t.hidden = !!libCat && t.dataset.cat !== libCat; });
}
function useLib(id) {
  const x = (libCache || []).find(q => q.design_id === id); if (!x) return;
  closeDlg("tb2StartDlg"); clearDraft("");
  const d = JSON.parse(JSON.stringify(x.d)); if (libCol === "school") delete d.palette;   // L1.2: in the colours you were looking at
  loadInto(d, { school: "", cardType: x.card_type || "student", name: "", basedOn: x.name, copiedFrom: x.design_id });
  refreshPreview(); setUrl(); withIdMark();
  toast(`Your own copy of ${x.name}${d.palette ? ", in its own colours (Colours → School colours changes that)" : ", in the school's colours"}. Give it a name when you save.`);
}
/* ---------- I2c: pictures from an imported PDF wait in this browser until Save (nothing is uploaded before) ---------- */
const pend = {};   // stand-in address -> { blob, kind, url (this browser's copy), up (Cloudinary address once uploaded) }
let pendSeq = Date.now();
function takePictures(d, pics) {
  const map = {};
  for (const p of pics || []) {
    const src = `https://res.cloudinary.com/ybh8palr/image/upload/madhur_digitals/import/p${++pendSeq}.png`, url = URL.createObjectURL(p.blob);
    pend[src] = { blob: p.blob, kind: p.kind, url, up: "" }; E.setSrcAlias(src, url); map[p.src] = src;
  }
  for (const sd of ["front", "back"]) for (const o of d[sd]) if (o.type === "image" && map[o.src]) o.src = map[o.src];
}
function pendIn() { const s = new Set(); for (const sd of ["front", "back"]) for (const o of design[sd]) if (o.type === "image" && E.PEND_RE.test(String(o.src || ""))) s.add(o.src); return [...s]; }
const lostPics = () => pendIn().filter(src => !pend[src]);
// every waiting picture of this design to Cloudinary (one at a time, with %); "" = all there, else what went wrong (the save stops; the ones done are kept)
async function uploadPend() {
  const todo = pendIn().filter(src => pend[src] && !pend[src].up);
  for (let i = 0; i < todo.length; i++) {
    const p = pend[todo[i]], word = `Uploading pictures: ${i + 1} of ${todo.length}`; let tok = busy(word + "…", 0);
    try { p.up = await uploadImported(p.blob, p.kind, pct => { tok = busy(`${word} (${pct}%)…`, pct); }); busyDone(tok); }
    catch (e) { busyDone(tok); return String((e && e.message) || e); }
  }
  for (const sd of ["front", "back"]) for (const o of design[sd]) if (o.type === "image" && pend[o.src] && pend[o.src].up) o.src = pend[o.src].up;
  return "";
}
const lostText = n => `${n} picture${n > 1 ? "s" : ""} from the imported PDF ${n > 1 ? "are" : "is"} no longer here: the page was closed before the design was saved, and pictures are kept only until Save. They show as grey boxes. Import the PDF again, or delete ${n > 1 ? "them" : "it"}.`;

/* ---------- I2b: a card from a PDF (js/tb2_import.js, loaded when first used) ---------- */
async function importPdf() {
  if (window.innerWidth < 900) return toast("Import from a PDF or SVG needs a laptop or desktop (a wider screen).", "error");
  let tok = busy("Loading the PDF import…");
  try { if (!window.TB2I) await loadScriptOnce("js/tb2_import.js?v=i2b"); busyDone(tok); }
  catch (e) { busyDone(tok); return failRetry("PDF import not loaded", e.message + " " + NET_ERR, importPdf); }
  closeDlg("tb2StartDlg"); lastFocus = document.activeElement;
  const open = st.id && !st.lib && !st.viewing ? { id: st.id, name: st.name } : null;   // I2c: a newer PDF of the open design can become its next version
  window.TB2I.open({ E, school: preview, cardType: kind(), replaceable: open, done: (d, fileName, how, pics, replace, left) => {
    takePictures(d, pics);
    if (replace && open && st.id === open.id) { const keep = { id: st.id, version: st.version, name: st.name, cardType: st.cardType, school: st.school, copiedFrom: st.copiedFrom };
      loadInto(d, keep); }
    else { clearDraft(""); loadInto(d, { school: "", cardType: st.cardType, basedOn: fileName }); }
    refreshPreview(); setUrl(); markDirty();   // as in the PDF: no ID mark added (the checks remind); unsaved until Save (leaving the page asks)
    toast(`Imported (${how === "exact" ? "exact look" : "editable"}). ${replace ? "Save to make it the next version of this design." : "Save it with a name."} Pictures are uploaded when you save.${left ? ` This file has ${left} more design${left > 1 ? "s" : ""}: New → Import from a PDF or SVG → Choose another design from it.` : ""}`, "success"); } });
}
async function uploadImported(blob, kind, onPct) {
  const fd = new FormData(); fd.append("file", blob, "picture." + (kind === "jpg" ? "jpg" : "png")); fd.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
  fd.append("public_id", `madhur_digitals/designs/${String(previewCode || "all").replace(/[^A-Za-z0-9_-]+/g, "_")}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`);
  const d = await xhrUpload(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, fd, onPct);
  if (!d || !d.secure_url) throw new Error((d && d.error && d.error.message) || "Upload failed. " + NET_ERR);
  if (!E.SRC_RE.test(d.secure_url)) throw new Error("The picture was uploaded to an unexpected place and can't be used.");
  return d.secure_url;
}
function loadScriptOnce(src) { return new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = src; sc.onload = ok; sc.onerror = () => no(new Error("Could not load " + src)); document.head.appendChild(sc); }); }
async function importLib() {
  if (!isAdminLogin()) return;
  try { if (!window.TB2_LIBRARY) await loadScriptOnce("js/tb2_library.js"); } catch (e) { return failRetry("Library designs not loaded", e.message, importLib); }
  const list = window.TB2_LIBRARY || [];
  const a = await ask("Madhur library", `${list.length} designs will be added to the library (designs already there are updated only if they changed). Every login with 🎨 Design templates will see them.`, [{ label: "Cancel", value: false }, { label: "Add to library", value: true, primary: true }]);
  if (!a) return;
  const tok = busy("Adding designs to the library…"), b = $("tb2LibImport"); if (b) { b.disabled = true; b.classList.add("is-busy"); }
  let res; try { res = await apiPost({ action: "importLibraryV2", designs: JSON.stringify(list) }); } catch (e) { res = { error: NET_ERR }; }
  busyDone(tok); if (b) { b.disabled = false; b.classList.remove("is-busy"); }
  if (!res || res.error || res.auth_error) return failRetry("Library not updated", (res && (res.error || res.message)) || NET_ERR, importLib);
  toast(`Library: ${res.added} added, ${res.updated} updated, ${res.same} unchanged`, "success");
  libCache = null; startStep2();
}
/* ---------- Open / Versions ---------- */
let openList = [];
async function loadOpenList() {
  const gal = $("tb2OpenGal"); gal.innerHTML = `<p class="tb2-empty">Loading…</p>`;
  const q = previewCode ? { school: previewCode } : { scope: "all" };   // L1.2: this school's designs (+ designs for all my schools), never other schools'
  let res; try { res = await apiGet(Object.assign({ action: "listDesignsV2", archived: $("tb2OpenRemoved").checked ? "1" : "" }, q)); } catch (e) { res = { error: NET_ERR }; }
  if (!res || res.error) { gal.innerHTML = `<p class="tb2-empty">${esc((res && res.error) || NET_ERR)}</p>`; return; }
  openList = res.designs || []; renderOpenList();
}
function schoolName(code) { const s = st.schools.find(x => x.code.toLowerCase() === String(code).toLowerCase()); return s ? s.name : code; }
function renderOpenList() {
  const q = $("tb2OpenSearch").value.trim().toLowerCase();
  const list = openList.filter(d => !q || (d.name + " " + schoolName(d.owner_school) + " " + d.owner_school).toLowerCase().includes(q));
  const CT = { student: "Students", staff: "Staff", management: "Management" };
  const tileOf = d => `<div class="tb2-tile"><span class="tb2-thumb">${d.thumb ? `<img src="${esc(d.thumb)}" alt="" width="108">` : ic("square")}</span>` +
    `<b>${esc(d.name)}</b>${printBadge(d.design_id)}<small>${esc(CT[d.card_type] || d.card_type)} · ${d.owner_school ? esc(schoolName(d.owner_school)) : "No specific school"}</small>` +
    `<small>Version ${d.version} · ${esc(d.updated_by)} · ${esc(d.updated_at ? new Date(d.updated_at).toLocaleDateString() : "")}</small>` +
    `<span class="tb2-row">${d.archived ? `<button type="button" class="tb2-btn" data-back="${esc(d.design_id)}">Bring back</button>` : `<button type="button" class="tb2-btn" data-open="${esc(d.design_id)}">Open</button><button type="button" class="tb2-btn tb2-btn--danger" data-rm="${esc(d.design_id)}" aria-label="Remove ${esc(d.name)}">Remove</button>`}</span></div>`;
  // L1.2: this school's own designs first, then the designs for all my schools
  const mine = list.filter(d => d.owner_school), all = list.filter(d => !d.owner_school);
  $("tb2OpenGal").innerHTML = list.length
    ? (mine.length ? `<h3 class="tb2-galhead tb2-opensec">${esc(preview.name || "This school")}'s designs</h3>` + mine.map(tileOf).join("") : "") +
      (all.length ? `<h3 class="tb2-galhead tb2-opensec">Designs for all my schools</h3>` + all.map(tileOf).join("") : "")
    : `<p class="tb2-empty">${openList.length ? "No design matches." : previewCode ? `No designs for ${esc(preview.name)} yet. Make one with New, then Save.` : "No designs for all your schools yet."}</p>`;
}
async function showOpen() {
  if (!(await okToLeave())) return;
  $("tb2OpenTitle").textContent = previewCode ? `Open a design · ${preview.name}` : "Open a design for all my schools";
  $("tb2OpenGal").onclick = async e => {
    const o = e.target.closest("[data-open]"), rm = e.target.closest("[data-rm]"), bk = e.target.closest("[data-back]");
    if (o) { closeDlg("tb2OpenDlg"); st.dirty = false; await openDesign(o.dataset.open); }
    if (rm || bk) {
      const id = (rm || bk).dataset.rm || (rm || bk).dataset.back;
      if (rm && !(await ask("Remove this design?", "It moves to Removed designs. You can bring it back later. Printed cards are not affected.", [{ label: "Cancel", value: false }, { label: "Remove", value: true, primary: true }]))) { openDlg("tb2OpenDlg"); return; }
      let res; try { res = await apiPost({ action: "archiveDesignV2", design_id: id, archived: !!rm }); } catch (err) { res = { error: NET_ERR }; }
      if (res && res.error) await tell("Couldn't change it", res.error); else toast(rm ? "Design removed" : "Design brought back");
      if (rm && id === st.id) loadInto(E.starter("blank"), {});
      if ($("tb2OpenDlg").hidden) openDlg("tb2OpenDlg");
      loadOpenList();
    }
  };
  openDlg("tb2OpenDlg"); loadOpenList();
}
/* ---------- Discard / Remove (L1.1) ---------- */
async function discardChanges() {
  if (st.saving) return;
  const isNew = !st.id;
  if (!isNew && !st.dirty) return;
  const a = await ask(isNew ? "Discard this new design?" : "Discard the changes?",
    isNew ? "This design was never saved. It is thrown away (with its draft on this computer) and you go back to the start screen. This can't be undone."
          : `Everything changed since the last save is thrown away and the design goes back to version ${st.viewing || st.version}. This can't be undone.`,
    [{ label: "Keep editing", value: false }, { label: "Discard", value: true, primary: true }]);
  if (!a) return;
  if (previewCode) delete brandPend[previewCode];   // unsaved school details (Option A) go too
  brandDirty = false; clearDraft(st.id || ""); st.dirty = false;
  if (isNew) { loadInto(E.starter("blank"), {}); refreshPreview(); setUrl(); toast("New design discarded"); await showStart(2); return; }
  const id = st.id, v = st.viewing || 0;
  if (await openDesign(id, v || undefined) !== false) toast("Changes discarded");
}
async function removeThisDesign() {
  if (!st.id || (st.lib && !isAdminLogin())) return;
  if (pinnedHere(st.id).length) return tell("Can't remove it", `${preview.name} prints its cards with this design. Set another design for printing there first (Schools → Edit school, or Use for printing on another design).`);
  const a = await ask("Remove this design?", "It moves to Removed designs (Open → Removed designs brings it back). Printed cards are not affected." + (st.dirty ? " Unsaved changes are thrown away." : ""),
    [{ label: "Cancel", value: false }, { label: "Remove", value: true, primary: true }]);
  if (!a) return;
  const tok = busy("Removing the design…");
  let res; try { res = await apiPost({ action: "archiveDesignV2", design_id: st.id, archived: true }); } catch (e) { res = { error: NET_ERR }; }
  busyDone(tok);
  if (res && res.used_for_printing) return tell("Can't remove it", res.error);   // T1c.1
  if (!res || res.error || res.auth_error) return failRetry("Couldn't remove the design", (res && (res.error || res.message)) || NET_ERR, removeThisDesign);
  if (previewCode) delete brandPend[previewCode];
  brandDirty = false; clearDraft(st.id); st.dirty = false;
  loadInto(E.starter("blank"), {}); refreshPreview(); setUrl(); toast("Design removed"); await showStart(2);
}
async function showVersions() {
  if (!st.id) return;
  const ol = $("tb2VerList"); ol.innerHTML = `<li>Loading…</li>`; openDlg("tb2VerDlg");
  let res; try { res = await apiGet({ action: "getDesignVersionsV2", design_id: st.id }); } catch (e) { res = { error: NET_ERR }; }
  if (!res || res.error) { ol.innerHTML = `<li>${esc((res && res.error) || NET_ERR)}</li>`; return; }
  ol.innerHTML = res.versions.map(v => `<li><div><b>Version ${v.version}${v.version === st.version ? " (newest)" : ""}</b><small>${esc(v.saved_by)} · ${esc(v.saved_at ? new Date(v.saved_at).toLocaleString() : "")}${v.note ? " · " + esc(v.note) : ""}</small></div>` +
    ((st.viewing || st.version) === v.version ? `<span class="tb2-hint">Open now</span>` : `<button type="button" class="tb2-btn" data-v="${v.version}">Open</button>`) + `</li>`).join("");
  ol.onclick = async e => { const b = e.target.closest("[data-v]"); if (!b) return; if (!(await okToLeave())) { openDlg("tb2VerDlg"); return; } closeDlg("tb2VerDlg"); st.dirty = false; const n = +b.dataset.v; await openDesign(st.id, n === st.version ? "" : n); };
}

/* ---------- start ---------- */
async function loadSchools() {
  st.schoolsErr = "";
  try {
    const data = await getSchools();
    if (!Array.isArray(data)) throw new Error((data && (data.error || data.message)) || NET_ERR);
    const hdr = (data && data[0]) || []; const ci = hdr.indexOf("school"), ni = hdr.indexOf("school_name");
    st.schools = (data || []).slice(1).filter(r => r && r[ci] !== "" && r[ci] != null).map(r => ({ code: String(r[ci]), name: String(r[ni] || r[ci]) }));
  } catch (e) { st.schools = []; st.schoolsErr = String((e && e.message) || NET_ERR); }
  fillHead();
}
async function start() {
  wire(); fitHeight(); samplesBar();
  const p = new URLSearchParams(location.search);
  const want = p.get("design"), school = p.get("school");
  loadInto(E.starter("blank"), {});
  const lt = loading("Loading your schools…");
  await loadSchools(); loadingDone(lt);
  // ?school= picks the school straight away; otherwise the last school used (only to highlight it on the start screen)
  const pick = findSchool(school) || (st.schools.length === 1 ? st.schools[0] : null);
  if (pick) { rememberSchool(pick.code); await choosePreview("s:" + pick.code); }
  if (want && /^d2_\d+$/.test(want)) { if (await openDesign(want)) return; }
  if (readDraft("")) { await offerDraft(""); if (st.dirty) return; }
  showStart(pick ? 2 : 1);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
window.__tb2 = { usePrint, printPin, discardChanges, removeThisDesign, get libCache() { return libCache; }, useLib, importLib, applySides, get side() { return side; }, get S() { return S; }, get guides() { return guideState; }, saveCopy, footerOf, replaceColour, gparse, gbuild, bgIds, bgToggle, setSel, get sel() { return selIds.slice(); }, importPdf, uploadImported, takePictures, pend, lostPics, uploadPend, state: st, get design() { return design; }, get samples() { return samples; }, get preview() { return preview; }, get sIdx() { return sIdx; }, get previewCode() { return previewCode; }, save, openDesign, draw, makeThumb, choosePreview, showStart, flip };
})();
