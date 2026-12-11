import { Alert,Platform } from 'react-native';

export function confirm(title:string,detail:string,approve:()=>void) {
  if(Platform.OS==='web') {
    if(globalThis.confirm(`${title}\n\n${detail}`))approve();
    return;
  }
  Alert.alert(title,detail,[{text:'Cancel',style:'cancel'},{text:'Confirm',onPress:approve}]);
}
