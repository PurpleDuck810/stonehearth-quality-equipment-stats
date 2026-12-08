quality_equipment_stats = {}

local log = radiant.log.create_logger('quality_equipment_stats')

local function is_mod_loaded(mod_name)
   for _, mod in ipairs(radiant.resources.get_mod_list()) do
      if mod == mod_name then
         return true
      end
   end
   return false
end

function quality_equipment_stats:_enrich_client_catalog()
   if self._catalog_enriched then
      return
   end

   local catalog_client = stonehearth and stonehearth.catalog_client
   local catalog = catalog_client and catalog_client._sv and catalog_client._sv.catalog
   if not catalog then
      return
   end

   self._catalog_enriched = true
   local updated = 0

   for uri, entry in pairs(catalog) do
      if type(entry) == 'table' and not entry.combat_healing and (entry.category == 'weapons' or entry.equipment_roles) then
         local ok, json = pcall(radiant.resources.load_json, uri)
         if ok and type(json) == 'table' then
            local entity_data = json.entity_data
            local healing_data = entity_data and entity_data['stonehearth:combat:healing_data']
            if healing_data and type(healing_data.base_healing) == 'number' and healing_data.base_healing > 0 then
               entry.combat_healing = healing_data.base_healing
               updated = updated + 1
            end
         end
      end
   end

   if updated > 0 and catalog_client.__saved_variables then
      catalog_client.__saved_variables:mark_changed()
      radiant.log.write_('quality_equipment_stats', 0, 'Enriched client catalog with combat_healing for ' .. tostring(updated) .. ' items')
   end
end

if is_mod_loaded('stonehearth_ace') then
   radiant.events.listen(radiant, 'stonehearth_ace:client:required_loaded', quality_equipment_stats, quality_equipment_stats._enrich_client_catalog)
else
   radiant.events.listen(radiant, 'radiant:required_loaded', quality_equipment_stats, quality_equipment_stats._enrich_client_catalog)
end

radiant.events.listen(radiant, 'radiant:client:server_ready', quality_equipment_stats, quality_equipment_stats._enrich_client_catalog)

return quality_equipment_stats
