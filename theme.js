'use strict';
// Loaded before the styles so the saved theme applies without a flash.
(()=>{
const KEY='salon-crm-theme',root=document.documentElement,media=matchMedia('(prefers-color-scheme: dark)');
let chosen=null;
const known=v=>v==='dark'||v==='light'?v:null;
try{chosen=known(localStorage.getItem(KEY))}catch{}
const apply=()=>{root.dataset.theme=chosen||(media.matches?'dark':'light')};
apply();
media.addEventListener('change',apply);
addEventListener('storage',e=>{if(e.key===KEY){chosen=known(e.newValue);apply()}});
document.addEventListener('click',e=>{
 if(!e.target.closest('[data-theme-toggle]'))return;
 chosen=root.dataset.theme==='dark'?'light':'dark';apply();
 try{localStorage.setItem(KEY,chosen)}catch{}
});
})();
