!include "Win\COM.nsh"

!macro SetStudioLinkIcon link
  ${If} ${FileExists} "${link}"
    !insertmacro ComHlpr_CreateInProcInstance ${CLSID_ShellLink} ${IID_IShellLink} r0 ""
    ${If} $0 P<> 0
      ${IUnknown::QueryInterface} $0 '("${IID_IPersistFile}",.r1)'
      ${If} $1 P<> 0
        ${IPersistFile::Load} $1 '("${link}",2).r2'
        ${If} $2 = 0
          ${IShellLink::GetPath} $0 '(.r3,${NSIS_MAX_STRLEN},0,4).r2'
          ${If} $2 = 0
          ${AndIf} $3 == $appExe
            ${IShellLink::GetIconLocation} $0 '(.r3,${NSIS_MAX_STRLEN},.r4).r2'
            ${If} $3 == ""
            ${OrIf} $3 == $appExe
              ${If} $4 = 0
                ${IShellLink::SetIconLocation} $0 '("$INSTDIR\resources\mimo-studio-1.ico",0).r2'
                ${If} $2 = 0
                  ${IPersistFile::Save} $1 '("${link}",1).r2'
                  System::Call 'shell32::SHChangeNotify(i 0x2000, i 5, w "${link}", p 0)'
                ${EndIf}
              ${EndIf}
            ${EndIf}
          ${EndIf}
        ${EndIf}
        ${IUnknown::Release} $1 ""
      ${EndIf}
      ${IUnknown::Release} $0 ""
    ${EndIf}
  ${EndIf}
!macroend

!macro customInstall
  System::Store S
  !insertmacro SetStudioLinkIcon "$newDesktopLink"
  !insertmacro SetStudioLinkIcon "$newStartMenuLink"
  System::Store L
!macroend
