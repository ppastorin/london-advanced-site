export const fixedBoards = Object.freeze({
 tube: {mode:'tube',station:'940GZZLUBST',line:'bakerloo',direction:'northbound',name:'Baker Street'},
 platform: {mode:'platform',station:'CLJ',platform:'11',name:'Clapham Junction'},
 concourse: {mode:'concourse',station:'WAT',name:'London Waterloo'},
});
export const platformPattern=/^(?:[0-9]{1,2}[A-Z]{0,2}|[A-Z]{1,2})$/i;
