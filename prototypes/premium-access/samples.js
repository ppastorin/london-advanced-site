// Fixed sets prevent different searches from revealing the rest of a catalogue.
window.laPreviewSamples = {
  bookshops: new Set(['bk001','bk003','bk014','bk043','bk058','bk062','bk110']),
  charity: new Set([
    'british-heart-foundation-brixton','british-heart-foundation-ealing','british-red-cross-greenwich',
    'cancer-research-uk-marylebone','crisis-hackney','oxfam-hampstead-bookshop','shelter-kensington-boutique'
  ]),
  trips: new Set(['st-albans','chislehurst','farnham','lewes','bosham','stratford-upon-avon']),
  markets: new Set([
    'lfm-ealing','lfm-marylebone','lfm-walthamstow','columbia-road-flower',
    'greenwich','spital-antiques','portobello-green','camden-passage','kew'
  ]),
  places: new Set([
    'LA-CB550F29','LA-46163074','LA-B47FA9BD','LA-7B42E937','LA-3C223037','LA-09A19EC7',
    'O4','LA-B00C7D7D','LA-00AA7D83','LA-049868CF','LA-5F4C8579','LA-D4B3D748',
    'LA-CBEB896B','LA-92B787E4','LA-DBCFCD75','LA-0C287E77','LA-36EE3D05','LA-289CB273',
    'LA-261025-03','LA-2405DFBC','O7','O11','R11','P1','BOOK-BK002','BOOK-BK042','P6','R5',
    'LA-29FCFB6C','LA-752A55AC','A7','LA-284131B6','LA-4C8F3F6E','V6'
  ])
};
