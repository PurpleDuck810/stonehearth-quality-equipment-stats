quality_equipment_stats = {}

local log = radiant.log.create_logger('quality_equipment_stats')

local monkey_patches = {
   qes_combat_service = 'stonehearth.services.server.combat.combat_service',
   qes_equipment_piece_component = 'stonehearth.components.equipment_piece.equipment_piece_component',
}

local function is_mod_loaded(mod_name)
   for _, mod in ipairs(radiant.resources.get_mod_list()) do
      if mod == mod_name then
         return true
      end
   end
   return false
end

function quality_equipment_stats:_on_required_loaded()
   if self._patches_applied then
      return
   end
   self._patches_applied = true

   for from, into in pairs(monkey_patches) do
      local monkey_see = require('monkey_patches.' .. from)
      local monkey_do = radiant.mods.require(into)
      if monkey_see and monkey_do then
         radiant.mixin(monkey_do, monkey_see)
         radiant.log.write_('quality_equipment_stats', 0, 'Applied server monkey patch \'' .. from .. '\' => \'' .. into .. '\'')
      else
         log:error('Failed to apply server monkey patch %s => %s', from, into)
      end
   end
end

if is_mod_loaded('stonehearth_ace') then
   radiant.log.write_('quality_equipment_stats', 0, 'Detected stonehearth_ace; waiting for stonehearth_ace:server:required_loaded')
   radiant.events.listen(radiant, 'stonehearth_ace:server:required_loaded', quality_equipment_stats, quality_equipment_stats._on_required_loaded)
else
   radiant.log.write_('quality_equipment_stats', 0, 'Running in vanilla mode; waiting for radiant:required_loaded')
   radiant.events.listen(radiant, 'radiant:required_loaded', quality_equipment_stats, quality_equipment_stats._on_required_loaded)
end

return quality_equipment_stats
