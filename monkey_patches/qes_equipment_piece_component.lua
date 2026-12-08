local EquipmentPieceComponent = require 'stonehearth.components.equipment_piece.equipment_piece_component'
local qes_lib = require 'quality_equipment_stats.lib.quality_stats_lib'

local QesEquipmentPieceComponent = class()

local DEFAULT_EQUIP_PREF_MULT = 10

-- ACE 环境存在 get_value，直接增强它；原版环境则增强 is_upgrade_for
if EquipmentPieceComponent.get_value then
   function QesEquipmentPieceComponent:get_value(job_component)
      local value = self:get_ilevel()
      if value < 0 and not self:get_can_unequip() then
         return nil
      end

      local quality = qes_lib.get_item_quality(self._entity)
      if value > 0 and quality > 1 and qes_lib.has_combat_stats(self._entity) then
         value = qes_lib.scale_float(value, quality)
      end

      local conditional_types = self._json.conditional_values
      for condition_type, conditional_values in pairs(conditional_types or {}) do
         for condition, conditional_value in pairs(conditional_values) do
            value = value + self:_get_conditional_value(condition_type, condition, conditional_value)
         end
      end

      local equipment_types = self:_get_equipment_types()
      local job_equip_prefs = job_component and job_component:get_equipment_preferences()
      if job_equip_prefs then
         local pref_mult = job_equip_prefs.multiplier or EquipmentPieceComponent.EQUIPMENT_PREFERENCE_MULTIPLIER or DEFAULT_EQUIP_PREF_MULT
         for _, pref_type in ipairs(job_equip_prefs.types) do
            if equipment_types[pref_type] then
               value = value * pref_mult
               break
            end
         end
      end

      if quality > 1 then
         value = value + (quality * 0.1)
      elseif quality == 1 then
         value = value + 0.1
      end

      return value
   end
else
   function QesEquipmentPieceComponent:_qes_get_upgrade_score()
      local ilevel = self:get_ilevel()
      if ilevel < 0 then
         return nil
      end

      local quality = qes_lib.get_item_quality(self._entity)
      if ilevel > 0 and quality > 1 and qes_lib.has_combat_stats(self._entity) then
         return qes_lib.scale_float(ilevel, quality) + (quality * 0.01)
      end

      return ilevel + (quality * 0.01)
   end

   function QesEquipmentPieceComponent:is_upgrade_for(unit)
      local slot = self:get_slot()
      if not slot then
         return false
      end

      local equipment_component = unit:get_component('stonehearth:equipment')
      local job_component = unit:get_component('stonehearth:job')
      if not equipment_component or not job_component then
         return false
      end

      local job_roles = job_component:get_roles()
      if not job_roles or not self:suitable_for_roles(job_roles) then
         return false
      end

      if self:get_required_job_level() > job_component:get_current_job_level() then
         return false
      end

      local this_score = self:_qes_get_upgrade_score()
      if not this_score or this_score < 0 then
         return false
      end

      local equipped = equipment_component:get_item_in_slot(slot)
      if equipped and equipped:is_valid() then
         local equipped_ep = equipped:get_component('stonehearth:equipment_piece')
         local current_score = equipped_ep and equipped_ep:_qes_get_upgrade_score()
         if not current_score or current_score >= this_score then
            return false
         end
      end

      return true
   end
end

function QesEquipmentPieceComponent:get_score_contribution()
   local score = 0
   local has_combat = qes_lib.has_combat_stats(self._entity)

   if self._json.military_score then
      score = self._json.military_score
   elseif self._json.ilevel and self._json.ilevel > 0 then
      score = self._json.ilevel
   else
      local weapon_data = radiant.entities.get_entity_data(self._entity, 'stonehearth:combat:weapon_data', false)
      if weapon_data then
         score = score + (weapon_data.base_damage or weapon_data.base_ranged_damage or 0)
      end

      local armor_data = radiant.entities.get_entity_data(self._entity, 'stonehearth:combat:armor_data', false)
      if armor_data and armor_data.base_damage_reduction then
         score = score + armor_data.base_damage_reduction
      end

      local healing_data = radiant.entities.get_entity_data(self._entity, 'stonehearth:combat:healing_data', false)
      if healing_data and healing_data.base_healing then
         score = score + healing_data.base_healing
      end
   end

   if score > 0 and has_combat then
      local quality = qes_lib.get_item_quality(self._entity)
      if quality > 1 then
         score = qes_lib.scale_stat(score, quality)
      end
   end

   return score
end

return QesEquipmentPieceComponent
