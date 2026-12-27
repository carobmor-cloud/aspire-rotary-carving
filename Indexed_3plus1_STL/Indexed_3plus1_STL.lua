-- VECTRIC LUA SCRIPT
-- Rotary Carving: 3+1 indexing and continuous rotation
-- Reads the chosen tools from Aspire's tool database and opens a web page that does the
-- rest: placing the STL, calculating every side, simulating, and saving the G-code.
-- Nothing heavy runs inside Aspire.
--
-- Provided as-is, without warranty. Simulate the G-code and make an air cut first.

local TITLE, VERSION, KEY = "Rotary Carving (3+1 and continuous)", "3.1.0", "Indexed3plus1STL"

local function try(fn)                          -- value, or nil if Aspire objects
  local ok, value = pcall(fn)
  if ok then return value end
end

local function js(x)                            -- text as a JavaScript string
  return '"' .. tostring(x):gsub('[%c"\\<>&\128-\255]', function(c)
    return string.format("\\u%04x", c:byte()) end) .. '"'
end

-- One tool as JavaScript, lengths in mm and rates in mm/min
local function describe(t)
  local k = t.InMM and 1 or 25.4
  local name = tostring(t.Name or "Tool")
  local text = tostring(try(function() return t.ToolTypeText end) or "")
  local tip = try(function() return t:TipRadius(true) end) or 0
  local kind = "flat"
  if (text .. " " .. name):lower():find("taper") then kind = "taper"
  elseif t.ToolType == Tool.BALL_NOSE then kind = "ball"
  elseif tip > 0 then kind = "bull" end
  local angle = tonumber(name:match("([%d%.]+)%s*[Dd]eg") or "") or try(function() return t.VBit_Angle end) or 0
  local rate = 1
  for unit, f in pairs({ MM_SEC = 60, MM_MIN = 1, METRES_MIN = 1000, INCHES_SEC = 1524, INCHES_MIN = 25.4, FEET_MIN = 304.8 }) do
    if t.RateUnits == try(function() return Tool[unit] end) then rate = f end
  end
  local out = { '"name":' .. js(name), '"kind":"' .. kind .. '"' }
  local function add(key, value)                -- leave out what the database doesn't have
    if type(value) == "number" and value > 0 then out[#out+1] = string.format('"%s":%.6g', key, value) end
  end
  add("dia", (t.ToolDia or 0) * k)
  if kind == "taper" or kind == "bull" then add("tip", tip) end
  if kind == "taper" then add("angle", angle) end
  add("stepover", (t.Stepover or 0) * k); add("stepdown", (t.Stepdown or 0) * k)
  add("feed", (t.FeedRate or 0) * rate); add("plunge", (t.PlungeRate or 0) * rate)
  add("rpm", t.SpindleSpeed); add("number", t.ToolNumber)
  return "{" .. table.concat(out, ",") .. "}"
end

local function run(script_path)
  local d = HTML_Dialog(false, "file:" .. script_path .. "\\Indexed_3plus1_STL.htm", 560, 330, TITLE)
  d:AddLabelField("GadgetVersion", VERSION)
  for _, s in ipairs({ "Rough", "Finish" }) do
    local button = s .. "ToolButton"
    d:AddLabelField(s .. "ToolName", "No tool selected")
    d:AddToolPicker(button, s .. "ToolName", ToolDBId(KEY .. s, ""))
    d:AddToolPickerValidToolType(button, Tool.END_MILL)
    d:AddToolPickerValidToolType(button, Tool.BALL_NOSE)
    d:AddToolPickerValidToolType(button, Tool.RADIUSED_END_MILL)
    try(function() d:AddToolPickerValidToolType(button, Tool.RADIUSED_ENGRAVING) end)
  end
  if not d:ShowDialog() then return false end

  local tools, in_mm = {}, nil
  for _, s in ipairs({ "Rough", "Finish" }) do
    local t = d:GetTool(s .. "ToolButton")
    if t then
      tools[#tools+1] = '"' .. s .. '":' .. describe(t)
      if in_mm == nil then in_mm = t.InMM end
      try(function() t.ToolDBId:SaveDefaults(KEY .. s, "") end)
    end
  end
  local job = VectricJob()
  if job.Exists then in_mm = job.InMM end
  local data = '{"app":"aspire","unit":"' .. ((in_mm == false) and "inch" or "mm") .. '","tools":{' .. table.concat(tools, ",") .. "}}"

  local f = io.open(script_path .. "\\App.htm", "rb")
  if not f then DisplayMessageBox("App.htm is missing from the gadget folder. Please reinstall the gadget."); return false end
  local page = f:read("*a"); f:close()
  local a, b = page:find("/*TOOLS*/null", 1, true)
  local out, path
  for _, folder in ipairs({ script_path, try(function() return os.getenv("TEMP") end) }) do
    path = folder .. "\\Indexed 3+1.html"
    out = io.open(path, "wb")
    if out then break end
  end
  if not out then DisplayMessageBox("The page could not be written to " .. tostring(path)); return false end
  out:write(page:sub(1, a - 1), data, page:sub(b + 1)); out:close()

  try(function() os.execute('start "" "' .. path .. '"') end)
  DisplayMessageBox("Rotary Carving opens in your web browser. Choose your STL there.\n\n" ..
    "If nothing opens, double-click this file:\n" .. path)
  return true
end

function main(script_path)
  local ok, result = pcall(run, script_path)
  if not ok then
    DisplayMessageBox(TITLE .. " stopped because of an error:\n\n" .. tostring(result))
    return false
  end
  return result
end
