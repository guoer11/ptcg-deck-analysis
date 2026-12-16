-- Display only: prefer the original set and collector number among already
-- verified effect-equivalent candidates. This does not establish foil identity.
do $patch$
declare
 src text := pg_get_functiondef('public.research_display_images_v520(text[])'::regprocedure);
 old_fragment constant text := 'select s.card_id,s.name,t.card_id,m.zh_name,t.image_url,''effect'',1';
 new_fragment constant text := 'select s.card_id,s.name,t.card_id,m.zh_name,t.image_url,''effect'',case when s.set_code<>'''' and s.collector_number<>'''' and t.set_code=s.set_code and t.collector_number=s.collector_number then 1 when s.set_code<>'''' and t.set_code=s.set_code then 2 else 3 end';
begin
 if position(new_fragment in src)>0 then return; end if;
 if (length(src)-length(replace(src,old_fragment,'')))/length(old_fragment)<>1 then
   raise exception 'Unexpected display image function definition';
 end if;
 execute replace(src,old_fragment,new_fragment);
end
$patch$;
